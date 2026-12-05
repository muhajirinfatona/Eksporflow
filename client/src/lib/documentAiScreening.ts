import type { Shipment, DocumentType } from "@shared/shipment";
export * from "@shared/crossDocumentScreening";

export type ScreeningSeverity = "error" | "warning" | "info" | "pass";
export type ScreeningCategory =
  | "commercial"
  | "banking"
  | "logistics"
  | "legal"
  | "spelling"
  | "structure";

export type ScreeningFixAction =
  | {
      type: "update_field";
      label: string;
      updates: Partial<Shipment>;
      successMessage: string;
    }
  | {
      type: "replace_typo";
      label: string;
      pattern: string;
      replacement: string;
      successMessage: string;
    }
  | {
      type: "open_master_data";
      label: string;
    }
  | {
      type: "enable_edit_mode";
      label: string;
    };

export interface ScreeningFinding {
  id: string;
  category: ScreeningCategory;
  severity: ScreeningSeverity;
  title: string;
  location: string;
  description: string;
  recommendation: string;
  fixAction?: ScreeningFixAction;
  secondaryAction?: {
    type: "open_master_data" | "enable_edit_mode";
    label: string;
  };
}

export interface DocumentScreeningReport {
  score: number; // 0 - 100
  status: "verified" | "warning" | "high_risk";
  summary: string;
  errorCount: number;
  warningCount: number;
  passedCount: number;
  findings: ScreeningFinding[];
  isEditedManual: boolean;
  screenedAt: string;
}

const TYPO_PATTERNS = [
  { regex: /\btelegrafic\b/i, source: "\\btelegrafic\\b", correct: "telegraphic", desc: "Ejaan keliru 'telegrafic' dalam naskah bahasa Inggris." },
  { regex: /\bcomodity\b/i, source: "\\bcomodity\\b", correct: "commodity", desc: "Ejaan keliru 'comodity' (kurang huruf 'm')." },
  { regex: /\binco[\s-]terms\b/i, source: "\\binco[\\s-]terms\\b", correct: "Incoterms 2020", desc: "Format penulisan sebaiknya merujuk standar resmi ICC 'Incoterms 2020'." },
  { regex: /\bagreemnt\b|\bagrement\b/i, source: "\\bagreemnt\\b|\\bagrement\\b", correct: "agreement", desc: "Ejaan keliru pada kata 'agreement'." },
  { regex: /\barbitation\b/i, source: "\\barbitation\\b", correct: "arbitration", desc: "Ejaan keliru 'arbitation' pada klausul penyelesaian sengketa." },
  { regex: /\bdiscrepency\b/i, source: "\\bdiscrepency\\b", correct: "discrepancy", desc: "Ejaan keliru 'discrepency' pada klausul klaim buyer." },
  { regex: /\bquantiy\b|\bquntity\b/i, source: "\\bquantiy\\b|\\bquntity\\b", correct: "quantity", desc: "Ejaan keliru pada kata 'quantity'." },
  { regex: /\breciept\b/i, source: "\\breciept\\b", correct: "receipt", desc: "Ejaan keliru 'reciept' (ejaan benar: 'receipt')." },
  { regex: /\binsurence\b/i, source: "\\binsurence\\b", correct: "insurance", desc: "Ejaan keliru pada kata 'insurance'." },
  { regex: /\bpaymnt\b/i, source: "\\bpaymnt\\b", correct: "payment", desc: "Ejaan keliru pada kata 'payment'." },
  { regex: /\bkomoditi\b/i, source: "\\bkomoditi\\b", correct: "komoditas", desc: "Bentuk baku KBBI adalah 'komoditas', bukan 'komoditi'." },
  { regex: /\bkwitansi\b/i, source: "\\bkwitansi\\b", correct: "kuitansi", desc: "Bentuk baku KBBI adalah 'kuitansi', bukan 'kwitansi'." },
  { regex: /\banalisa\b/i, source: "\\banalisa\\b", correct: "analisis", desc: "Bentuk baku KBBI adalah 'analisis', bukan 'analisa'." },
];

const ARBITRATION_CLAUSE_ID =
  "Arbitrase & Penyelesaian Sengketa: Setiap perselisihan yang timbul dari kontrak ini diselesaikan secara musyawarah, atau jika tidak tercapai, melalui Badan Arbitrase Nasional Indonesia (BANI Jakarta) atau ICC International Court of Arbitration sesuai ketentuan Incoterms 2020.";
const ARBITRATION_CLAUSE_EN =
  "Arbitration & Dispute Resolution: Any dispute arising out of or in connection with this contract shall be settled amicably, failing which it shall be finally resolved by arbitration under the Rules of BANI (Indonesian National Board of Arbitration) or ICC Arbitration.";

const FORCE_MAJEURE_CLAUSE_ID =
  "Keadaan Kahar (Force Majeure): Kedua pihak dibebaskan dari tanggung jawab keterlambatan akibat bencana alam, perang, embargo pemerintah, atau pemogokan pelabuhan sesuai ICC Force Majeure Clause 2020.";
const FORCE_MAJEURE_CLAUSE_EN =
  "Force Majeure: Neither party shall be liable for delay or non-performance caused by natural disasters, war, government embargo, or port strikes in accordance with the ICC Force Majeure Clause 2020.";

function appendSpecialTerm(existing: string | undefined, clause: string): string {
  const base = (existing || "").trim();
  return base ? `${base}\n\n${clause}` : clause;
}

/**
 * Menjalankan audit kepatuhan kontekstual sesuai jenis dokumen ekspor (PI, SC, CI, PL, SI)
 * berbasis data transaksi aktual, lengkap dengan aksi perbaikan langsung.
 */
export function screenExportDocument(
  shipment: Shipment,
  docType: DocumentType,
  currentTextOrHtml: string = "",
  isId: boolean = false,
): DocumentScreeningReport {
  const findings: ScreeningFinding[] = [];
  const textContent = currentTextOrHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  const isEditedManual = Boolean(shipment.docEditorMode && currentTextOrHtml.length > 50);

  const isFinancialDoc =
    docType === "Quotation" ||
    docType === "Proforma Invoice" ||
    docType === "Commercial Invoice" ||
    docType === "Sales Contract";
  const isSalesContract = docType === "Sales Contract";
  const isCargoDoc =
    docType === "Packing List" ||
    docType === "Shipping Instruction" ||
    docType === "Bill of Lading";
  const isShippingDoc =
    docType === "Shipping Instruction" || docType === "Bill of Lading";

  // Hitung nilai & kuantitas aktual dari lineItems atau field utama
  const activeLineItems = Array.isArray(shipment.lineItems) && shipment.lineItems.length > 0
    ? shipment.lineItems
    : [];
  const totalQty = activeLineItems.length > 0
    ? activeLineItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
    : Number(shipment.quantity) || 0;
  const totalContractValue = activeLineItems.length > 0
    ? activeLineItems.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
        0,
      )
    : (Number(shipment.quantity) || 0) * (Number(shipment.unitPrice) || 0);

  const currency = shipment.currency || "USD";
  const unitLabel = shipment.unit || "carton";
  const cartonQty = Number(shipment.cartonQty) || 0;
  const cartonWeight = Number(shipment.cartonWeight) || 0;
  const totalNetKg = cartonQty * cartonWeight;

  // ------------------------------------------------------------------
  // 1. KEMASAN, KUANTITAS & KALKULASI NILAI
  // ------------------------------------------------------------------
  if (cartonQty <= 0 || cartonWeight <= 0) {
    findings.push({
      id: "err-packaging-missing",
      category: "commercial",
      severity: "error",
      title: "Data kemasan atau berat per kemasan belum lengkap",
      location: "Spesifikasi Kemasan",
      description: `Jumlah kemasan (${cartonQty}) atau berat per kemasan (${cartonWeight} kg) bernilai nol sehingga berat bersih tidak dapat dihitung.`,
      recommendation: "Lengkapi jumlah koli dan berat per kemasan di Data Master transaksi.",
      fixAction: {
        type: "open_master_data",
        label: "Lengkapi di Data Master",
      },
    });
  } else if (totalQty > 0 && unitLabel.toLowerCase().includes("carton") && Math.abs(cartonQty - totalQty) > 0) {
    findings.push({
      id: "err-packaging-math",
      category: "commercial",
      severity: "error",
      title: "Jumlah kemasan tidak sinkron dengan kuantitas order",
      location: "Spesifikasi Kemasan",
      description: `Tercatat ${cartonQty.toLocaleString("id-ID")} kemasan, berbeda dengan kuantitas order ${totalQty.toLocaleString("id-ID")} ${unitLabel}.`,
      recommendation: `Samakan jumlah kemasan menjadi ${totalQty.toLocaleString("id-ID")} agar Packing List dan Invoice konsisten.`,
      fixAction: {
        type: "update_field",
        label: `Sinkronkan ke ${totalQty.toLocaleString("id-ID")} kemasan`,
        updates: { cartonQty: totalQty },
        successMessage: `Jumlah kemasan disinkronkan menjadi ${totalQty.toLocaleString("id-ID")}.`,
      },
      secondaryAction: {
        type: "open_master_data",
        label: "Ubah di Data Master",
      },
    });
  } else {
    const netMt = (totalNetKg / 1000).toLocaleString("id-ID", { maximumFractionDigits: 2 });
    findings.push({
      id: "pass-packaging-math",
      category: "commercial",
      severity: "pass",
      title: "Kalkulasi kemasan & berat bersih",
      location: "Spesifikasi Kemasan",
      description: `${cartonQty.toLocaleString("id-ID")} kemasan @ ${cartonWeight} kg = ${totalNetKg.toLocaleString("id-ID")} kg (${netMt} MT)`,
      recommendation: "Spesifikasi kemasan sudah sinkron.",
    });
  }

  if (isFinancialDoc) {
    if (totalContractValue <= 0 || totalQty <= 0) {
      findings.push({
        id: "err-commercial-total",
        category: "commercial",
        severity: "error",
        title: "Nilai transaksi atau kuantitas barang masih nol",
        location: "Rincian Harga & Barang",
        description: "Harga satuan atau jumlah barang belum diisi sehingga total nilai faktur bernilai 0.",
        recommendation: "Isi kuantitas dan harga satuan pada Data Master sebelum menerbitkan dokumen komersial.",
        fixAction: {
          type: "open_master_data",
          label: "Isi Harga di Data Master",
        },
      });
    } else {
      const formattedTotal = totalContractValue.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const detailSummary =
        activeLineItems.length > 1
          ? `${activeLineItems.length} item (${totalQty.toLocaleString("id-ID")} ${unitLabel}) = ${currency} ${formattedTotal}`
          : `${totalQty.toLocaleString("id-ID")} ${unitLabel} × ${currency} ${(Number(shipment.unitPrice) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} = ${currency} ${formattedTotal}`;
      findings.push({
        id: "pass-commercial-total",
        category: "commercial",
        severity: "pass",
        title: docType === "Sales Contract" ? "Kalkulasi nilai kontrak" : "Kalkulasi nilai faktur",
        location: "Rincian Barang & Harga",
        description: detailSummary,
        recommendation: "Perhitungan nilai transaksi sudah akurat.",
      });
    }
  }

  // ------------------------------------------------------------------
  // 2. PERBANKAN & SYARAT PEMBAYARAN (PI, CI, SC)
  // ------------------------------------------------------------------
  if (isFinancialDoc) {
    const rawSwift = (shipment.bankSwift || "").trim().toUpperCase();
    const rawAccount = (shipment.bankAccountNo || "").trim();
    const validSwift = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(rawSwift);

    if (!rawSwift || !rawAccount) {
      findings.push({
        id: "warn-bank-incomplete",
        category: "banking",
        severity: "warning",
        title: "Rekening bank & kode SWIFT perusahaan belum diisi",
        location: "Data Perbankan",
        description:
          "Nomor rekening atau kode SWIFT perusahaan belum tersimpan di transaksi ini (dokumen masih memakai rekening contoh). Pastikan rekening asli terisi sebelum dikirim ke buyer.",
        recommendation: "Masukkan nama bank, nomor rekening, dan kode SWIFT resmi perusahaan Anda di Data Master.",
        fixAction: {
          type: "open_master_data",
          label: "Isi Rekening di Data Master",
        },
      });
    } else if (!validSwift) {
      findings.push({
        id: "err-swift-invalid",
        category: "banking",
        severity: "error",
        title: "Format kode SWIFT bank tidak valid",
        location: "Data Perbankan",
        description: `Kode SWIFT '${rawSwift}' tidak memenuhi standar internasional ISO 9362 (8 atau 11 karakter alfanumerik).`,
        recommendation: "Perbaiki kode SWIFT bank eksportir di Data Master agar transfer T/T tidak ditolak bank koresponden.",
        fixAction: {
          type: "open_master_data",
          label: "Perbaiki di Data Master",
        },
      });
    } else {
      findings.push({
        id: "pass-swift-valid",
        category: "banking",
        severity: "pass",
        title: "Rekening & kode SWIFT bank valid",
        location: "Data Perbankan",
        description: `${shipment.bankName || "Bank Eksportir"} · SWIFT ${rawSwift} · No. Rek ${rawAccount}`,
        recommendation: "Data perbankan memenuhi standar ISO 9362.",
      });
    }

    const paymentText = (shipment.paymentTerms || "").trim();
    const paymentLower = paymentText.toLowerCase();
    const hasProtection =
      paymentLower.includes("advance") ||
      paymentLower.includes("dp") ||
      paymentLower.includes("down payment") ||
      paymentLower.includes("uang muka") ||
      paymentLower.includes("l/c") ||
      paymentLower.includes("letter of credit");

    if (!paymentText || !hasProtection) {
      findings.push({
        id: "warn-no-advance-payment",
        category: "banking",
        severity: "warning",
        title: "Syarat pembayaran belum mencantumkan DP atau L/C",
        location: "Syarat Pembayaran",
        description:
          paymentText
            ? `Syarat pembayaran '${paymentText}' belum mencantumkan uang muka (DP) atau jaminan L/C sehingga risiko modal produksi ditanggung penuh eksportir.`
            : "Ketentuan pembayaran masih kosong.",
        recommendation: "Terapkan skema aman seperti 30%–50% DP (T/T) di muka dan pelunasan terhadap salinan B/L.",
        fixAction: {
          type: "update_field",
          label: "Terapkan 30% DP + 70% Copy B/L",
          updates: {
            paymentTerms: "30% Advance Payment (T/T), 70% against Scanned Copy of B/L",
          },
          successMessage: "Syarat pembayaran diperbarui ke 30% DP + 70% against Copy of B/L.",
        },
        secondaryAction: {
          type: "open_master_data",
          label: "Atur Manual di Data Master",
        },
      });
    } else {
      findings.push({
        id: "pass-advance-payment",
        category: "banking",
        severity: "pass",
        title: "Ketentuan pembayaran aman (DP / L/C)",
        location: "Syarat Pembayaran",
        description: paymentText,
        recommendation: "Skema pembayaran melindungi arus kas eksportir.",
      });
    }
  }

  // ------------------------------------------------------------------
  // 3. DIMENSI, CBM & LOGISTIK PENGAPALAN (PL, SI, BL, dan Incoterms)
  // ------------------------------------------------------------------
  if (isCargoDoc) {
    const l = Number(shipment.cartonLength) || 0;
    const w = Number(shipment.cartonWidth) || 0;
    const h = Number(shipment.cartonHeight) || 0;
    if (l <= 0 || w <= 0 || h <= 0) {
      findings.push({
        id: "err-cbm-dimensions",
        category: "logistics",
        severity: "error",
        title: "Dimensi kemasan (P × L × T) belum lengkap",
        location: "Volume & CBM Kargo",
        description: "Dimensi kemasan diperlukan untuk menghitung total kubikasi (CBM) pada Packing List dan Shipping Instruction.",
        recommendation: "Isi ukuran kemasan dalam cm agar kalkulasi CBM akurat.",
        fixAction: {
          type: "update_field",
          label: "Isi Dimensi Standar (40×30×25 cm)",
          updates: { cartonLength: 40, cartonWidth: 30, cartonHeight: 25 },
          successMessage: "Dimensi kemasan standar (40×30×25 cm) diterapkan.",
        },
        secondaryAction: {
          type: "open_master_data",
          label: "Isi Ukuran Asli di Data Master",
        },
      });
    } else {
      const totalCbm = ((l * w * h) / 1_000_000) * cartonQty;
      findings.push({
        id: "pass-cbm-dimensions",
        category: "logistics",
        severity: "pass",
        title: "Dimensi kemasan & kubikasi CBM terhitung",
        location: "Volume & CBM Kargo",
        description: `${l}×${w}×${h} cm · Total volume ${totalCbm.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} CBM`,
        recommendation: "Data dimensi dan volume sudah lengkap.",
      });
    }

    if (!(shipment.packageType || "").trim()) {
      findings.push({
        id: "warn-package-type",
        category: "logistics",
        severity: "warning",
        title: "Jenis kemasan belum dicantumkan",
        location: "Spesifikasi Kemasan",
        description: "Jenis kemasan (mis. Carton box, PP Woven Bag, Drum) wajib jelas pada Packing List dan manifes pelayaran.",
        recommendation: "Tetapkan jenis kemasan standar untuk kargo ini.",
        fixAction: {
          type: "update_field",
          label: "Setel ke 'Carton box'",
          updates: { packageType: "Carton box" },
          successMessage: "Jenis kemasan diatur ke 'Carton box'.",
        },
        secondaryAction: {
          type: "open_master_data",
          label: "Ubah di Data Master",
        },
      });
    }
  }

  // Incoterms & Named Place (semua dokumen kecuali PL murni jika tidak perlu, tetap berguna di PI/CI/SC/SI)
  const incoterm = (shipment.incoterm || "FOB").toUpperCase();
  const namedPlace = (shipment.namedPlace || "").trim();
  const isIndonesiaPort =
    /indonesia|makassar|tanjung\s*priok|jakarta|surabaya|perak|belawan|semarang|emas|panjang|palembang|pontianak|balikpapan|bitung/i.test(
      namedPlace,
    );

  if (!namedPlace) {
    findings.push({
      id: "err-named-place-empty",
      category: "logistics",
      severity: "error",
      title: `Lokasi penyerahan (Named Place) untuk ${incoterm} kosong`,
      location: "Ketentuan Pengapalan",
      description: `Incoterms ${incoterm} wajib mencantumkan nama pelabuhan/tempat penyerahan secara spesifik.`,
      recommendation:
        incoterm === "FOB" || incoterm === "FCA" || incoterm === "EXW"
          ? "Isi pelabuhan muat asal di Indonesia (mis. Makassar New Port, Indonesia)."
          : `Isi pelabuhan tujuan sesuai destinasi (${shipment.destination || "Port of Destination"}).`,
      fixAction: {
        type: "update_field",
        label:
          incoterm === "FOB" || incoterm === "FCA" || incoterm === "EXW"
            ? "Isi Makassar New Port, Indonesia"
            : `Isi ${shipment.destination || "Port of Destination"}`,
        updates: {
          namedPlace:
            incoterm === "FOB" || incoterm === "FCA" || incoterm === "EXW"
              ? "Makassar New Port, Indonesia"
              : shipment.destination || "Port of Destination",
        },
        successMessage: "Lokasi penyerahan (Named Place) telah dilengkapi.",
      },
      secondaryAction: {
        type: "open_master_data",
        label: "Ubah di Data Master",
      },
    });
  } else if (incoterm === "FOB" && !isIndonesiaPort) {
    findings.push({
      id: "warn-incoterm-named-place",
      category: "logistics",
      severity: "warning",
      title: "Named Place pada Incoterms FOB mengarah ke luar negeri",
      location: "Ketentuan Pengapalan",
      description: `Tertulis '${namedPlace}'. Pada FOB, lokasi penyerahan wajib merupakan pelabuhan muat di negara asal (Indonesia), bukan pelabuhan bongkar.`,
      recommendation: "Ubah Named Place ke pelabuhan muat di Indonesia agar sesuai ICC Incoterms 2020.",
      fixAction: {
        type: "update_field",
        label: "Ubah ke Makassar New Port, Indonesia",
        updates: { namedPlace: "Makassar New Port, Indonesia" },
        successMessage: "Named Place FOB disesuaikan ke Makassar New Port, Indonesia.",
      },
      secondaryAction: {
        type: "open_master_data",
        label: "Pilih Pelabuhan di Data Master",
      },
    });
  } else {
    findings.push({
      id: "pass-incoterm-consistency",
      category: "logistics",
      severity: "pass",
      title: `Incoterms ${incoterm} sesuai`,
      location: "Ketentuan Pengapalan",
      description: `${incoterm} ${namedPlace} (Incoterms 2020)`,
      recommendation: "Ketentuan pengapalan sudah sesuai standar Incoterms 2020.",
    });
  }

  // Detail Pengapalan Khusus Shipping Instruction / B/L
  if (isShippingDoc) {
    const missingShippingFields: string[] = [];
    if (!(shipment.bookingNumber || "").trim()) missingShippingFields.push("No. Booking");
    if (!(shipment.containerNumber || "").trim()) missingShippingFields.push("No. Kontainer");
    if (!(shipment.sealNumber || "").trim()) missingShippingFields.push("No. Segel (Seal)");
    if (!(shipment.vesselName || "").trim()) missingShippingFields.push("Nama Kapal (Vessel)");

    if (missingShippingFields.length > 0) {
      findings.push({
        id: "warn-shipping-details",
        category: "logistics",
        severity: "warning",
        title: "Detail pengapalan (Booking / Kontainer / Seal) belum lengkap",
        location: "Instruksi Pengapalan (SI)",
        description: `Field berikut belum diisi: ${missingShippingFields.join(", ")}. Forwarder membutuhkan data ini untuk menerbitkan draf B/L dan VGM.`,
        recommendation: "Lengkapi data booking, kontainer, segel, dan kapal pada Data Master sebelum mengirim SI ke forwarder.",
        fixAction: {
          type: "open_master_data",
          label: "Lengkapi di Data Master",
        },
      });
    } else {
      findings.push({
        id: "pass-shipping-details",
        category: "logistics",
        severity: "pass",
        title: "Identitas kapal, kontainer & segel lengkap",
        location: "Instruksi Pengapalan (SI)",
        description: `${shipment.vesselName} · Kontainer ${shipment.containerNumber} · Seal ${shipment.sealNumber}`,
        recommendation: "Data operasional siap diteruskan ke pelayaran.",
      });
    }
  }

  // ------------------------------------------------------------------
  // 4. KLAUSUL HUKUM (KHUSUS SALES CONTRACT)
  // ------------------------------------------------------------------
  if (isSalesContract) {
    const combinedLegalText = `${textContent} ${shipment.contractSpecialTerms || ""}`.toLowerCase();
    const hasArbitration =
      combinedLegalText.includes("arbitration") ||
      combinedLegalText.includes("arbitrase") ||
      combinedLegalText.includes("bani");
    const hasForceMajeure =
      combinedLegalText.includes("force majeure") ||
      combinedLegalText.includes("keadaan kahar");

    if (!hasArbitration) {
      const clause = isId ? ARBITRATION_CLAUSE_ID : ARBITRATION_CLAUSE_EN;
      findings.push({
        id: "warn-missing-arbitration",
        category: "legal",
        severity: "warning",
        title: "Klausul Arbitrase belum tercantum",
        location: "Pasal 6 · Arbitrase",
        description:
          "Belum ditemukan klausul penyelesaian sengketa (BANI Jakarta atau ICC Arbitration) pada naskah Sales Contract.",
        recommendation: "Sisipkan klausul arbitrase standar BANI/ICC agar sengketa tidak harus melalui pengadilan negara pembeli.",
        fixAction: {
          type: "update_field",
          label: "Sisipkan Klausul Arbitrase",
          updates: {
            contractSpecialTerms: appendSpecialTerm(shipment.contractSpecialTerms, clause),
          },
          successMessage: "Klausul Arbitrase standar BANI/ICC berhasil disisipkan ke Sales Contract.",
        },
        secondaryAction: {
          type: "enable_edit_mode",
          label: "Edit Naskah Manual",
        },
      });
    } else {
      findings.push({
        id: "pass-arbitration",
        category: "legal",
        severity: "pass",
        title: "Klausul Arbitrase & penyelesaian sengketa tercantum",
        location: "Pasal 6 · Arbitrase",
        description: "Klausul arbitrase internasional (BANI / ICC) sudah melindungi Sales Contract.",
        recommendation: "Klausul hukum sengketa sudah sesuai.",
      });
    }

    if (!hasForceMajeure) {
      const clause = isId ? FORCE_MAJEURE_CLAUSE_ID : FORCE_MAJEURE_CLAUSE_EN;
      findings.push({
        id: "warn-missing-force-majeure",
        category: "legal",
        severity: "warning",
        title: "Klausul Force Majeure belum tercantum",
        location: "Pasal 6 · Force Majeure",
        description:
          "Belum ditemukan klausul pembebasan tanggung jawab untuk keadaan kahar (bencana alam, embargo, pemogokan pelabuhan) pada Sales Contract.",
        recommendation: "Sisipkan klausul Force Majeure standar ICC 2020 pada kontrak.",
        fixAction: {
          type: "update_field",
          label: "Sisipkan Klausul Force Majeure",
          updates: {
            contractSpecialTerms: appendSpecialTerm(shipment.contractSpecialTerms, clause),
          },
          successMessage: "Klausul Force Majeure (ICC 2020) berhasil disisipkan ke Sales Contract.",
        },
        secondaryAction: {
          type: "enable_edit_mode",
          label: "Edit Naskah Manual",
        },
      });
    } else {
      findings.push({
        id: "pass-force-majeure",
        category: "legal",
        severity: "pass",
        title: "Klausul Force Majeure tercantum",
        location: "Pasal 6 · Force Majeure",
        description: "Klausul pembebasan tanggung jawab keadaan kahar (ICC 2020) tersedia pada kontrak.",
        recommendation: "Perlindungan keadaan kahar sudah aktif.",
      });
    }
  }

  // ------------------------------------------------------------------
  // 5. DETEKSI TYPO & KEUTUHAN IDENTITAS BUYER (SEMUA DOKUMEN)
  // ------------------------------------------------------------------
  for (const typo of TYPO_PATTERNS) {
    if (typo.regex.test(textContent)) {
      findings.push({
        id: `typo-${typo.correct}`,
        category: "spelling",
        severity: "warning",
        title: `Perbaikan ejaan: gunakan '${typo.correct}'`,
        location: isEditedManual ? "Naskah hasil edit" : "Naskah dokumen",
        description: typo.desc,
        recommendation: `Ganti kata yang keliru menjadi '${typo.correct}' agar dokumen terlihat profesional.`,
        fixAction: {
          type: "replace_typo",
          label: `Perbaiki ke '${typo.correct}'`,
          pattern: typo.source,
          replacement: typo.correct,
          successMessage: `Ejaan diperbaiki otomatis menjadi '${typo.correct}'.`,
        },
        secondaryAction: {
          type: "enable_edit_mode",
          label: "Edit Naskah Manual",
        },
      });
    }
  }

  if (isEditedManual && (shipment.buyer || "").trim().length >= 3) {
    const buyerNeedle = shipment.buyer.trim().toLowerCase().slice(0, 8);
    const hasBuyerInEdit = textContent.toLowerCase().includes(buyerNeedle);
    if (!hasBuyerInEdit) {
      findings.push({
        id: "err-buyer-name-missing",
        category: "structure",
        severity: "error",
        title: "Nama buyer tidak ditemukan pada naskah",
        location: "Identitas Pembeli",
        description: `Nama buyer '${shipment.buyer}' tidak terbaca pada naskah dokumen hasil edit.`,
        recommendation: "Kembalikan nama lengkap badan hukum buyer agar dokumen tetap sah secara hukum.",
        fixAction: {
          type: "enable_edit_mode",
          label: "Edit Naskah Dokumen",
        },
      });
    }
  }

  // ------------------------------------------------------------------
  // 6. SKOR & RINGKASAN AKHIR
  // ------------------------------------------------------------------
  const errorCount = findings.filter((f) => f.severity === "error").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  const passedCount = findings.filter((f) => f.severity === "pass").length;

  let score = 100 - errorCount * 25 - warningCount * 8;
  score = Math.max(20, Math.min(100, score));

  let status: "verified" | "warning" | "high_risk" = "verified";
  if (errorCount > 0 || score < 70) {
    status = "high_risk";
  } else if (warningCount > 0 || score < 90) {
    status = "warning";
  }

  let summary = "";
  if (status === "verified") {
    summary = `Seluruh pemeriksaan kepatuhan untuk ${docType} terpenuhi. Dokumen siap diterbitkan.`;
  } else if (status === "warning") {
    summary = `Ditemukan ${warningCount} hal yang perlu ditinjau pada ${docType}. Gunakan tombol perbaikan di bawah bila perlu.`;
  } else {
    summary = `Ditemukan ${errorCount} kesalahan kritis pada ${docType} yang perlu diperbaiki sebelum terbit.`;
  }

  return {
    score,
    status,
    summary,
    errorCount,
    warningCount,
    passedCount,
    findings,
    isEditedManual,
    screenedAt: new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  };
}
