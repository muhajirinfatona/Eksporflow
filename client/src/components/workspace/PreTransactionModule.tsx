import { StatusPill } from "@/components/workspace/Primitives";
import type { PreTransactionDraftData } from "@shared/exportCompliance";
import { formatMoney } from "@shared/format";
import type { Pricing } from "@shared/pricing";
import type { ScreenId } from "@shared/risk";
import type { Shipment } from "@shared/shipment";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  FileText,
  Mail,
  Paperclip,
  Printer,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, useEffect } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

interface PreTransactionModuleProps {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  pricing: Pricing;
  navigate: (screen: ScreenId) => void;
  isDemo?: boolean;
}

const BUYER_VALIDATION_CHECKS: { id: string; labelId: string; labelEn: string; tagId: string; tagEn: string }[] = [
  {
    id: "reg_checked",
    labelId: "Registrasi Bisnis / Nomor VAT / EORI Valid",
    labelEn: "Valid Business Registration / VAT / EORI Number",
    tagId: "Legalitas",
    tagEn: "Legality",
  },
  {
    id: "domain_checked",
    labelId: "Email Domain Resmi Perusahaan",
    labelEn: "Official Company Domain Email",
    tagId: "Kontak",
    tagEn: "Contact",
  },
  {
    id: "port_sanction_checked",
    labelId: "Pelabuhan Tujuan Bebas Sanksi & Embargo",
    labelEn: "Destination Port Free of Sanctions & Embargoes",
    tagId: "Kepatuhan",
    tagEn: "Compliance",
  },
  {
    id: "dp_guard_checked",
    labelId: "Komitmen Pembayaran Aman (DP Min. 30% T/T / L/C)",
    labelEn: "Secure Payment Terms (Min. 30% Advance T/T / L/C)",
    tagId: "Finansial",
    tagEn: "Financial",
  },
  {
    id: "spec_sample_checked",
    labelId: "Spesifikasi Mutu, Grade & Kemasan Disepakati",
    labelEn: "Quality Specs, Grade & Packaging Agreed",
    tagId: "Kargo",
    tagEn: "Cargo",
  },
];

interface AttachedFileItem {
  id: string;
  name: string;
  size: string;
}

interface DraftParams {
  docType: NonNullable<PreTransactionDraftData["docType"]>;
  tone: NonNullable<PreTransactionDraftData["tone"]>;
  companyName: string;
  country: string;
  exporter: string;
  signatory: string;
  product: string;
  hsCode: string;
  quantity: number;
  unit: string;
  offerValue: string;
  incoterm: string;
  destination: string;
  paymentTerms: string;
  customNotes: string;
  refNum: string;
  formattedDateId: string;
  formattedDateEn: string;
  attachmentsList: string[];
}

// =========================================================================
// 1. DRAF DALAM BAHASA INDONESIA (UNTUK REVIEW & EDIT LANGSUNG)
// =========================================================================
function buildDraftCopyId(params: DraftParams): { subject: string; body: string } {
  const buyer = params.companyName || "[Nama Perusahaan Buyer]";
  const countrySuffix = params.country ? ` (${params.country})` : "";
  const exporter = (params.exporter || "[Nama Perusahaan Anda]").replace(/\s*\(Demo\)/gi, "").trim();
  const signatory = (params.signatory || "Manajer Penjualan Ekspor").replace(/\s*\(Demo\)/gi, "").trim();
  const product = params.product || "[Nama Komoditas Ekspor]";
  const hsRaw = params.hsCode || "";
  const hs = hsRaw ? ` (HS Code: ${hsRaw})` : "";
  const route = params.destination || "[Pelabuhan Tujuan]";
  const notesBlock = params.customNotes ? `\n\nCATATAN KHUSUS & KETENTUAN TAMBAHAN:\n${params.customNotes}` : "";

  const volStr =
    params.quantity > 0
      ? `${params.quantity.toLocaleString("id-ID")} ${params.unit || "MT"} (Est. 1 x 20' FCL)`
      : `19.2 MT (1 x 20' FCL / 320 Karung Goni @60kg)`;

  const unitPrice =
    params.quantity > 0
      ? formatMoney(Math.round(parseFloat(params.offerValue.replace(/[^0-9.]/g, "") || "24590") / params.quantity), "USD")
      : "$1,280 / MT";

  const attachmentSection =
    params.attachmentsList.length > 0
      ? `\n\nLAMPIRAN DOKUMEN RESMI:\n${params.attachmentsList.map((att, i) => `${i + 1}. ${att}`).join("\n")}`
      : "";

  // 1. INQUIRY
  if (params.docType === "inquiry") {
    if (params.tone === "formal") {
      const subject = `[SURAT MINAT RESMI EKSPOR] Pengenalan & Penawaran Pasokan Komersial: ${product}${hs} — ${exporter}`;
      const body = `NOMOR SURAT: ${params.refNum}
TANGGAL: ${params.formattedDateId}

KEPADA YTH: Pimpinan Divisi Pengadaan & Sourcing Global
            ${buyer}${countrySuffix}
DARI: Divisi Penjualan Ekspor & Perdagangan Internasional, ${exporter}
PERIHAL: ${subject}

Dengan hormat,

Atas nama ${exporter}, eksportir berizin dan terdaftar resmi di Indonesia (NIB & Terdaftar Kepabeanan DJBC), kami bermaksud memperkenalkan perusahaan kami sebagai pemasok komersial terakreditasi untuk komoditas ekspor ${product}${hs}.

Kami menerapkan standar mutu ekspor internasional dan protokol fitosanitari secara ketat, dengan kapasitas pasokan reguler sebesar ${volStr} per siklus pengapalan serta ketertelusuran rantai pasok penuh.

PARAMETER UTAMA PASOKAN & KESEPAKATAN:
1. Komoditas & Grade: ${product}${hs}
2. Kapasitas Pengapalan: ${volStr}
3. Indikasi Basis Penyerahan: ${params.incoterm} (${route})
4. Pelabuhan Muat Asal: Pelabuhan Utama Indonesia (Tanjung Priok / Tanjung Perak / Belawan)
5. Kepatuhan Mutu: Fitosanitari, Certificate of Origin (e-SKA), dan standar jaminan mutu internasional.${notesBlock}

Apabila divisi pengadaan Anda sedang mengevaluasi pemasok komoditas terpercaya dari Indonesia, kami siap mengirimkan spesifikasi teknis lengkap, lembar hasil uji lab, serta sampel produk resmi.${attachmentSection}

Atas perhatian dan kesempatan kerja sama yang baik ini, kami ucapkan terima kasih.

Hormat kami,
${signatory}
Divisi Penjualan Ekspor
${exporter}
Republik Indonesia`;
      return { subject, body };
    }

    if (params.tone === "semi_formal") {
      const subject = `[PENGENALAN PASOKAN EKSPOR] Peluang Suplai Komersial: ${product} — ${exporter}`;
      const body = `Kepada Yth. Tim Pengadaan di ${buyer}${countrySuffix},

Semoga surat ini menjumpai Anda dalam keadaan baik. Kami dari ${exporter}, eksportir berizin dari Indonesia, ingin memperkenalkan pasokan komoditas ekspor unggulan kami: ${product}${hs}.

Kami dapat menyediakan pengapalan komersial secara rutin (${volStr}) dengan dokumen ekspor lengkap, termasuk Sertifikat Fitosanitari, Certificate of Origin (e-SKA), dan sertifikat mutu surveyor independen.

• Komoditas: ${product}${hs}
• Kapasitas Pasokan: ${volStr}
• Basis Penyerahan: ${params.incoterm} (${route})
• Pelabuhan Muat: Pelabuhan Utama Indonesia${notesBlock}

Bila Anda berminat meninjau profil penawaran atau membutuhkan sampel awal, silakan beri tahu kami agar segera kami siapkan.${attachmentSection}

Salam hormat,
${signatory}
${exporter}`;
      return { subject, body };
    }

    const subject = `[PENAWARAN AWAL EKSPOR] Pasokan ${product} (${volStr}) — ${exporter}`;
    const body = `Halo Tim Pengadaan ${buyer},

Berikut rangkuman kapasitas pasokan komoditas ekspor dari ${exporter}:
• Produk: ${product}${hs}
• Kuantitas: ${volStr}
• Basis Penyerahan: ${params.incoterm} (${route})
• Legalitas: Terdaftar NIB & Bea Cukai RI (Fito, e-SKA Ready)${notesBlock}${attachmentSection}

Silakan konfirmasi bila Anda membutuhkan lembar spesifikasi mutu atau draf penawaran harga resmi.

Terima kasih,
${signatory} — ${exporter}`;
    return { subject, body };
  }

  // 2. QUOTATION
  if (params.docType === "quotation") {
    if (params.tone === "formal") {
      const subject = `[SURAT PENAWARAN HARGA RESMI] Penawaran Ekspor: ${product} (${params.incoterm} ${route}) — Ref: ${params.refNum}`;
      const body = `NOMOR SURAT: ${params.refNum}
TANGGAL: ${params.formattedDateId}
MASA BERLAKU: 14 Hari Kalender sejak Tanggal Penerbitan

KEPADA YTH: Divisi Pengadaan & Komersial
            ${buyer}${countrySuffix}
DARI: Meja Penetapan Harga Ekspor & Komersial, ${exporter}
PERIHAL: ${subject}

Dengan hormat,

Terima kasih atas permintaan informasi dan ketertarikan pihak Anda terhadap komoditas ${product}. Atas nama ${exporter}, dengan ini kami menyampaikan penawaran harga komersial resmi dengan rincian parameter kesepakatan sebagai berikut:

1. RINGKASAN PENAWARAN KOMERSIAL:
• Komoditas: ${product}${hs}
• Kuantitas Pesanan: ${volStr}
• Ketentuan Penyerahan: ${params.incoterm} (${route})
• Indikasi Harga Satuan: ${unitPrice}
• Total Nilai Penawaran: ${params.offerValue}

2. KETENTUAN PEMBAYARAN & PROTEKSI DEVISA:
• Struktur Pembayaran: ${params.paymentTerms || "30% Uang Muka (DP) via T/T saat Sales Contract ditandatangani; 70% Pelunasan terhadap salinan dokumen resmi (Draft B/L, Commercial Invoice, Packing List, Certificate of Origin, dan Phyto)"}.
• Alternatif Pembayaran: Irrevocable Documentary Letter of Credit (L/C at sight) yang diterbitkan bank internasional terakreditasi.

3. SPESIFIKASI MUTU & KELENGKAPAN DOKUMEN:
• Standar Kemasan: Standar kemaritiman internasional ekspor.
• Dokumen yang Disertakan: Bill of Lading (B/L), Commercial Invoice, Packing List, Certificate of Origin (e-SKA), Sertifikat Fitosanitari & Fumigasi, dan Certificate of Analysis / Mutu.${notesBlock}

4. KONFIRMASI PEMESANAN:
Untuk menyetujui penawaran ini atau melanjutkan ke penerbitan Proforma Invoice (PI) / Sales Contract, silakan membalas surat ini atau menghubungi kami secara langsung.${attachmentSection}

Atas kerja sama yang terjalin dengan baik, kami ucapkan terima kasih.

Hormat kami,
${signatory}
Manajer Komersial Ekspor
${exporter}`;
      return { subject, body };
    }

    if (params.tone === "semi_formal") {
      const subject = `[PENAWARAN HARGA EKSPOR] Penawaran Komersial: ${product} (${params.incoterm} ${route}) — Ref: ${params.refNum}`;
      const body = `Kepada Yth. Tim Pengadaan di ${buyer}${countrySuffix},

Merujuk pada komunikasi kita mengenai pengadaan ${product}, kami dari ${exporter} dengan senang hati menyampaikan penawaran harga resmi sebagai berikut:

• Produk: ${product}${hs}
• Volume: ${volStr}
• Nilai Penawaran: ${params.offerValue} (${params.incoterm} ${route})
• Syarat Pembayaran: ${params.paymentTerms || "30% DP T/T, 70% Pelunasan terhadap salinan B/L"}
• Dokumen Resmi: B/L, Invoice, Packing List, e-SKA, Sertifikat Fitosanitari.${notesBlock}

Penawaran ini berlaku selama 14 hari kalender. Kami menyertakan dokumen pendukung resmi di bawah ini untuk ditinjau oleh tim Anda.${attachmentSection}

Bila ada detail yang perlu disesuaikan, kami siap berdiskusi lebih lanjut.

Salam hangat,
${signatory}
${exporter}`;
      return { subject, body };
    }

    const subject = `[QUOTATION RINGKAS] ${product} (${volStr}) — ${params.incoterm} ${route}`;
    const body = `Halo Tim Pengadaan ${buyer},

Berikut rincian penawaran harga ekspor untuk ${product}:
• Kuantitas: ${volStr}
• Harga Penawaran: ${params.offerValue} (${params.incoterm} ${route})
• Ketentuan Pembayaran: ${params.paymentTerms || "DP 30% T/T, Pelunasan 70% saat B/L terbit"}
• Legalitas Dokumen: Lengkap (Fito, e-SKA, Surveyor Certificate)${notesBlock}${attachmentSection}

Bila disetujui, kami dapat langsung menerbitkan Proforma Invoice (PI) untuk finalisasi.

Terima kasih,
${signatory} — ${exporter}`;
    return { subject, body };
  }

  // 3. NEGOTIATION
  if (params.tone === "formal") {
    const subject = `[SURAT NEGOSIASI KOMERSIAL] Penyelarasan Ketentuan & Finalisasi Kontrak: ${product} — Ref: ${params.refNum}`;
    const body = `NOMOR SURAT: ${params.refNum}
TANGGAL: ${params.formattedDateId}

KEPADA YTH: Direksi Pengadaan & Komersial
            ${buyer}${countrySuffix}
DARI: Meja Negosiasi Ekspor, ${exporter}
PERIHAL: ${subject}

Dengan hormat,

Kami telah menerima dan mempelajari catatan korespondensi dari pihak Anda terkait penawaran komoditas ${product} (${volStr}, basis ${params.incoterm} ${route} dengan nilai penawaran ${params.offerValue}).

Demi terwujudnya kemitraan dagang yang saling menguntungkan dalam jangka panjang, manajemen kami mengusulkan kerangka kesepakatan yang diselaraskan sebagai berikut:

1. STRUKTUR HARGA & KETENTUAN PENYERAHAN:
• Opsi Utama: Mempertahankan basis ${params.incoterm} (${route}) dengan nilai kesepakatan ${params.offerValue}.
• Alternatif Penyesuaian: Penawaran ulang berbasis FOB Pelabuhan Utama Indonesia bila pihak Anda menghendaki pengelolaan kapal kargo mandiri.

2. KEAMANAN PEMBAYARAN & PROTEKSI ARUS KAS:
• Struktur yang Disepakati: 30% Uang Muka (DP) saat penandatanganan Sales Contract; 70% Pelunasan terhadap salinan dokumen pengapalan lengkap (Draft B/L, Commercial Invoice, Packing List, dan Sertifikat Fitosanitari).
• Opsi Alternatif: Irrevocable Documentary L/C at Sight dari bank internasional terkemuka.

3. KETERTELUSURAN & PENGAWASAN SEBELUM PENGAPALAN:
• Pihak Anda dipersilakan menunjuk surveyor independen (SGS / Sucofindo) untuk melakukan inspeksi mutu dan timbang di gudang muat sebelum stuffing kontainer.${notesBlock}${attachmentSection}

Apabila klausul ini telah sesuai, kami akan segera menerbitkan Sales Contract & Proforma Invoice (PI) resmi untuk ditandatangani bersama.

Hormat kami,
${signatory}
Meja Negosiasi Dagang Ekspor
${exporter}`;
    return { subject, body };
  }

  if (params.tone === "semi_formal") {
    const subject = `[NEGOSIASI KONTRAK EKSPOR] Penyelarasan Syarat & Ketentuan: ${product} — Ref: ${params.refNum}`;
    const body = `Kepada Yth. Tim Pengadaan di ${buyer}${countrySuffix},

Terima kasih atas tanggapan dan masukan Anda terkait penawaran harga kami sebelumnya untuk ${product}.

Kami menghargai diskusi ini dan ingin menawarkan jalan tengah yang fleksibel agar transaksi ini dapat segera terealisasi:

1. Penyesuaian Harga/Volume: Nilai komersial ${params.offerValue} untuk kuantitas ${volStr} (${params.incoterm} ${route}).
2. Skema Pembayaran: DP 30% T/T untuk mengamankan slot kargo dan proses sertifikasi karantina; pelunasan 70% setelah salinan B/L resmi dikirimkan.
3. Jaminan Mutu: Dokumen analisis laboratorium dan inspeksi mutu independen sebelum pengapalan.${notesBlock}${attachmentSection}

Mohon konfirmasi kesesuaian poin di atas agar kami dapat menyiapkan dokumen kontrak final.

Salam hangat,
${signatory}
${exporter}`;
    return { subject, body };
  }

  const subject = `[PENYELARASAN SYARAT] Finalisasi Ketentuan Penyerahan & Pembayaran: ${product} — Ref: ${params.refNum}`;
  const body = `Halo Tim Pengadaan ${buyer},

Menindaklanjuti negosiasi terkait ${product} (${volStr}):
• Harga/Nilai Akhir: ${params.offerValue} (${params.incoterm} ${route})
• Pembayaran: DP 30% T/T, sisa 70% saat salinan B/L terbit
• Dokumen: Lengkap (e-SKA, Phyto, COA)${notesBlock}${attachmentSection}

Silakan beri konfirmasi agar Proforma Invoice (PI) dapat segera kami proses.

Terima kasih,
${signatory} — ${exporter}`;
  return { subject, body };
}

// =========================================================================
// 2. DRAF DALAM BAHASA INGGRIS (UNTUK PENGIRIMAN RESMI KE BUYER)
// =========================================================================
function buildDraftCopyEn(params: DraftParams): { subject: string; body: string } {
  const buyer = params.companyName || "Procurement Department";
  const countrySuffix = params.country ? ` (${params.country})` : "";
  const exporter = (params.exporter || "PT Nusantara Ekspor Mandiri").replace(/\s*\(Demo\)/gi, "").trim();
  const signatory = (params.signatory || "Export Sales Department").replace(/\s*\(Demo\)/gi, "").trim();
  const product = params.product || "Kopi Arabika Gayo Grade 1";
  const hsRaw = params.hsCode || "0901.11.10";
  const hs = hsRaw ? ` (HS Code: ${hsRaw})` : "";
  const route = params.destination || "Destination Port";
  const notesBlock = params.customNotes ? `\n\nSPECIAL NOTES & REQUIREMENTS:\n${params.customNotes}` : "";

  const volStr =
    params.quantity > 0
      ? `${params.quantity.toLocaleString("en-US")} ${params.unit || "MT"} (Approx. 1 x 20' FCL)`
      : `19.2 MT (1 x 20' FCL / 320 Jute Bags @60kg)`;

  const unitPrice =
    params.quantity > 0
      ? formatMoney(Math.round(parseFloat(params.offerValue.replace(/[^0-9.]/g, "") || "24590") / params.quantity), "USD")
      : "$1,280 / MT";

  const attachmentSection =
    params.attachmentsList.length > 0
      ? `\n\nENCLOSURES / ATTACHED DOCUMENTS:\n${params.attachmentsList.map((att, i) => `${i + 1}. ${att}`).join("\n")}`
      : "";

  if (params.docType === "inquiry") {
    if (params.tone === "formal") {
      const subject = `[OFFICIAL EXPORT INQUIRY] Introduction & Commercial Supply Presentation: ${product}${hs} — ${exporter}`;
      const body = `REF NO: ${params.refNum}
DATE: ${params.formattedDateEn}

TO: Head of Procurement & Global Sourcing
    ${buyer}${countrySuffix}
FROM: Export Sales & Trade Division, ${exporter}
SUBJECT: ${subject}

Dear Sir / Madam,

On behalf of ${exporter}, a licensed and registered Indonesian exporter (NIB & Customs Certified), we have the honor to introduce our company as an accredited commercial supplier of export-grade ${product}${hs}.

We operate under stringent international food safety and phytosanitary quality protocols, maintaining regular supply capacity of ${volStr} per shipping cycle with full traceability.

KEY SUPPLY PARAMETERS:
1. Commodity & Grade: ${product}${hs}
2. Commercial Volume: ${volStr}
3. Indicative Delivery Term: ${params.incoterm} (${route})
4. Origin Loading Port: Indonesian Main Port (Tanjung Priok / Tanjung Perak / Belawan)
5. Export Compliance: Phytosanitary Certificate, Certificate of Origin (e-SKA), and quality assurance.${notesBlock}

Should your desk be evaluating qualified Indonesian suppliers, we would be pleased to dispatch our technical specifications and lab analysis sheets.${attachmentSection}

We look forward to establishing a prosperous and enduring trade partnership.

Sincerely,
${signatory}
Export Sales Division
${exporter}
Republic of Indonesia`;
      return { subject, body };
    }

    if (params.tone === "semi_formal") {
      const subject = `[SUPPLY INTRODUCTION] Commercial Supply Opportunities: ${product} — ${exporter}`;
      const body = `Dear Purchasing Team at ${buyer}${countrySuffix},

We are pleased to introduce ${exporter}, an Indonesian exporter specializing in export-ready ${product}${hs}.

We supply consistent commercial shipments (${volStr}) with full export compliance, including Phytosanitary Certification, Certificate of Origin (e-SKA), and independent surveyor inspection.

Delivery Basis: ${params.incoterm} (${route})
Loading Port: Indonesian Main Port${notesBlock}

Should your desk be evaluating qualified Indonesian suppliers, we would be pleased to dispatch specifications and samples.${attachmentSection}

Best regards,
${signatory}
${exporter}`;
      return { subject, body };
    }

    const subject = `[INQUIRY / INTRODUCTION] ${product} Export Supply Specs & Capacity — ${exporter}`;
    const body = `Hi ${buyer} Sourcing Team,

Here is a brief overview of our export supply capabilities for ${product}:
• Commodity: ${product}${hs}
• Volume: ${volStr}
• Basis: ${params.incoterm} (${route})
• Compliance: Fully licensed exporter (Phyto, e-SKA COO Ready)${notesBlock}${attachmentSection}

Please let us know if you require technical spec sheets or sample dispatches.

Best regards,
${signatory} — ${exporter}`;
    return { subject, body };
  }

  if (params.docType === "quotation") {
    if (params.tone === "formal") {
      const subject = `[OFFICIAL COMMERCIAL QUOTATION] Formal Export Offer: ${product} (${params.incoterm} ${route}) — Ref: ${params.refNum}`;
      const body = `REF NO: ${params.refNum}
DATE: ${params.formattedDateEn}
VALIDITY: 14 Calendar Days from Date of Issuance

TO: Procurement & Commercial Division
    ${buyer}${countrySuffix}
FROM: Commercial & Export Pricing Desk, ${exporter}
SUBJECT: ${subject}

Dear Sir / Madam,

We thank you for your esteemed inquiry regarding ${product}. On behalf of ${exporter}, we have the pleasure to submit our formal commercial price quotation under the agreed parameters below:

1. COMMERCIAL OFFER SUMMARY:
• Product / Commodity: ${product}${hs}
• Order Volume: ${volStr}
• Delivery Basis: ${params.incoterm} (${route})
• Unit Price Indication: ${unitPrice}
• Total Commercial Offer Value: ${params.offerValue}

2. PAYMENT & DEVISEN PROTECTION TERMS:
• Payment Structure: ${params.paymentTerms || "30% Advance Down Payment upon Sales Contract; 70% Balance payable upon presentation of verified Draft B/L, Commercial Invoice, Packing List, Certificate of Origin, and Phytosanitary Certificate"}.
• Alternative Instrument: Irrevocable Documentary Letter of Credit (L/C at sight) issued by a top-tier prime international bank.

3. QUALITY STANDARD & DOCUMENTATION:
• Packaging: Standard maritime export packing.
• Enclosed Documents: Bill of Lading (B/L), Commercial Invoice, Packing List, Certificate of Origin (e-SKA), Phytosanitary & Fumigation Certificate, and Surveyor Certificate of Weight & Quality (SGS / Sucofindo).${notesBlock}

4. ORDER CONFIRMATION:
To confirm acceptance of this quotation or initiate a formal Proforma Invoice (PI), kindly endorse this document or contact our export desk.${attachmentSection}

We remain at your disposal for any clarifications.

Yours faithfully,
${signatory}
Commercial Export Manager
${exporter}`;
      return { subject, body };
    }

    if (params.tone === "semi_formal") {
      const subject = `[COMMERCIAL QUOTATION] Export Price Offer: ${product} (${params.incoterm} ${route}) — Ref: ${params.refNum}`;
      const body = `Dear Purchasing Team at ${buyer}${countrySuffix},

Thank you for your interest in our commodities. We are pleased to provide our formal commercial quotation for ${product} under the following parameters:

• Commodity: ${product}${hs}
• Order Volume: ${volStr}
• Total Offer: ${params.offerValue} (${params.incoterm} ${route})
• Payment Terms: ${params.paymentTerms || "30% Advance T/T, 70% Balance against B/L Copy"}
• Documentation: B/L, Commercial Invoice, Packing List, e-SKA (COO), Phytosanitary Certificate.${notesBlock}

This quotation remains valid for 14 calendar days. Please review the enclosed technical documents below.${attachmentSection}

Should you require adjustments to terms or volume, please let us know.

Best regards,
${signatory}
${exporter}`;
      return { subject, body };
    }

    const subject = `[PRICE QUOTATION] ${product} (${params.incoterm} ${route}) — Indicative Offer & Terms`;
    const body = `Dear ${buyer} Team,

Please find our export pricing for ${product}:
• Volume: ${volStr}
• Offer: ${params.offerValue} (${params.incoterm} ${route})
• Payment: ${params.paymentTerms || "30% DP T/T, 70% against B/L copy"}
• Documents: Full export compliance documentation included${notesBlock}${attachmentSection}

Upon your confirmation, we will promptly issue the formal Proforma Invoice (PI).

Best regards,
${signatory} — ${exporter}`;
    return { subject, body };
  }

  // negotiation
  if (params.tone === "formal") {
    const subject = `[COMMERCIAL NEGOTIATION] Terms Alignment & Contract Finalization: ${product} — Ref: ${params.refNum}`;
    const body = `REF NO: ${params.refNum}
DATE: ${params.formattedDateEn}

TO: Executive Procurement Directorate
    ${buyer}${countrySuffix}
FROM: Trade Negotiation Desk, ${exporter}
SUBJECT: ${subject}

Dear Sir / Madam,

We acknowledge receipt of your correspondence and notes concerning our previous quotation for ${product} (${volStr}, ${params.incoterm} ${route} at ${params.offerValue}).

In the interest of fostering a long-term mutually advantageous commercial alliance, our executive board has reviewed your requested terms and proposes the following aligned framework:

1. PRICING & INCOTERM STRUCTURE:
• Option A: Maintained at ${params.incoterm} (${route}) with consolidated ocean freight booking at ${params.offerValue}.
• Option B: Re-quoted at FOB Indonesian Main Port, granting your desk the flexibility to nominate your contracted ocean carrier.

2. PAYMENT SAFETY & CASH FLOW ALIGNMENT:
• Agreed Structure: 30% Advance Down Payment upon Sales Contract; 70% Balance payable upon presentation of verified Draft B/L, Commercial Invoice, and Phytosanitary Certificate prior to original surrender.
• Optional Instrument: Irrevocable Documentary Letter of Credit (L/C at sight) issued by a top-tier prime international bank.

3. TRANSPARENCY & PRE-SHIPMENT SUPERVISION:
• Your desk is warmly invited to deputize an independent inspection surveyor (SGS / Sucofindo) for pre-shipment sampling and container stuffing verification.${notesBlock}${attachmentSection}

Upon your concurrence, we shall immediately issue the bilateral Sales Contract and Proforma Invoice.

Respectfully yours,
${signatory}
Trade Negotiation Desk
${exporter}`;
    return { subject, body };
  }

  if (params.tone === "semi_formal") {
    const subject = `[TRADE NEGOTIATION] Counter-Offer & Flexible Terms: ${product} — Ref: ${params.refNum}`;
    const body = `Dear Purchasing Team at ${buyer}${countrySuffix},

Thank you for your feedback regarding our initial commercial quotation for ${product}.

We appreciate our partnership discussions and would like to propose a flexible middle ground to bring this shipment forward:

1. Pricing/Volume Alignment: ${params.offerValue} for ${volStr} under ${params.incoterm} (${route}).
2. Payment Terms: 30% T/T Advance to initiate production and secure shipping space; 70% balance upon transmission of the official B/L copy.
3. Quality Assurance: Full lab analysis and independent pre-shipment surveyor certification.${notesBlock}${attachmentSection}

Please review this proposal and let us know if we can proceed with issuing the draft Sales Contract.

Warm regards,
${signatory}
${exporter}`;
    return { subject, body };
  }

  const subject = `[TERMS ALIGNMENT] Final Payment & Delivery Terms: ${product} — Ref: ${params.refNum}`;
  const body = `Hi ${buyer} Procurement Team,

Following up on our negotiations for ${product} (${volStr}):
• Final Agreed Value: ${params.offerValue} (${params.incoterm} ${route})
• Payment: 30% DP T/T, 70% against B/L copy
• Compliance: Full export documentation (e-SKA, Phyto, COA)${notesBlock}${attachmentSection}

Kindly confirm your approval so we can finalize the Proforma Invoice (PI).

Best regards,
${signatory} — ${exporter}`;
  return { subject, body };
}

// =========================================================================
// MAIN PRE-TRANSACTION MODULE COMPONENT
// =========================================================================
export function PreTransactionModule({
  shipment,
  update,
  pricing,
  navigate,
  isDemo = false,
}: PreTransactionModuleProps) {
  const { locale } = useLanguage();
  const isEn = locale === "EN";

  const draft = shipment.preTransactionData ?? {};
  const docType = draft.docType ?? "quotation";
  const tone = draft.tone ?? "formal";
  const prospectCompany = draft.prospectCompany ?? shipment.buyer ?? "";
  const prospectCountry = draft.prospectCountry ?? shipment.buyerCountry ?? "";
  const prospectEmail = draft.prospectEmail ?? shipment.buyerEmail ?? "";
  const customNotes = draft.customNotes ?? "";
  const checklist = draft.buyerVerifiedChecklist ?? [];
  const [draftActivated, setDraftActivated] = useState<boolean>(
    () => isDemo || Boolean(prospectCompany.trim() || shipment.product?.trim())
  );

  // Active letter language tab: "id" (Indonesian review/edit) or "en" (English export send)
  const [letterLang, setLetterLang] = useState<"id" | "en">(() => (locale === "EN" ? "en" : "id"));
  const [isTranslated, setIsTranslated] = useState(false);

  useEffect(() => {
    if (locale === "EN") {
      setLetterLang("en");
    } else if (locale === "ID") {
      setLetterLang("id");
    }
  }, [locale]);

  // Custom user overrides for Indonesian draft
  const [customSubjectId, setCustomSubjectId] = useState<string>("");
  const [customBodyId, setCustomBodyId] = useState<string>("");

  // Custom user overrides for English draft
  const [customSubjectEn, setCustomSubjectEn] = useState<string>("");
  const [customBodyEn, setCustomBodyEn] = useState<string>("");

  // Native file input ref (Gmail-style attachment button)
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Attached files state (Gmail-style list — sample attachments only in Demo mode)
  const [attachedFiles, setAttachedFiles] = useState<AttachedFileItem[]>(() =>
    isDemo
      ? [
          {
            id: "f_default_quo",
            name:
              docType === "inquiry"
                ? "Official_Export_Inquiry_INQ-2026.pdf"
                : docType === "negotiation"
                ? "Commercial_Negotiation_Agreement_NEG-2026.pdf"
                : "Official_Commercial_Quotation_QUO-2026.pdf",
            size: "168 KB",
          },
          {
            id: "f_default_spec",
            name: `Technical_Spec_Sheet_${(shipment.product || "Export_Commodity").replace(/\s+/g, "_")}.pdf`,
            size: "115 KB",
          },
          {
            id: "f_default_profile",
            name: "Company_Profile_PT_Nusantara_Ekspor_Mandiri.pdf",
            size: "240 KB",
          },
        ]
      : []
  );

  const formattedDateId = useMemo(() => {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }, []);

  const formattedDateEn = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }, []);

  const refNum = useMemo(() => {
    const prefix = docType === "inquiry" ? "INQ" : docType === "negotiation" ? "NEG" : "QUO";
    const datePart = new Date().toISOString().slice(0, 7).replace("-", "/");
    return `${prefix}/NEM/${datePart}/088`;
  }, [docType]);

  const updateDraft = (patch: Partial<PreTransactionDraftData>) => {
    update("preTransactionData", {
      ...draft,
      ...patch,
    });
  };

  const toggleChecklist = (id: string) => {
    const next = checklist.includes(id)
      ? checklist.filter((item) => item !== id)
      : [...checklist, id];
    updateDraft({ buyerVerifiedChecklist: next });
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: AttachedFileItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const sizeKb = Math.max(1, Math.round(f.size / 1024));
      const sizeStr = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
      newItems.push({
        id: `upload_${Date.now()}_${i}`,
        name: f.name,
        size: sizeStr,
      });
    }

    setAttachedFiles((prev) => [...prev, ...newItems]);
    toast.success(`${newItems.length} berkas berhasil dilampirkan`);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRemoveFile = (id: string) => {
    setAttachedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddPresetFile = (name: string, size: string) => {
    if (attachedFiles.some((f) => f.name === name)) {
      toast.info(`Berkas "${name}" sudah terlampir`);
      return;
    }
    setAttachedFiles((prev) => [...prev, { id: `preset_${Date.now()}`, name, size }]);
    toast.success(`Berkas "${name}" berhasil dilampirkan`);
  };

  const attachmentsList = useMemo(() => {
    return attachedFiles.map((f) => f.name);
  }, [attachedFiles]);

  const draftParams: DraftParams = useMemo(
    () => ({
      docType,
      tone,
      companyName: prospectCompany,
      country: prospectCountry,
      exporter: shipment.exporter,
      signatory: shipment.signatoryName || "",
      product: shipment.product,
      hsCode: shipment.hsCode,
      quantity: shipment.quantity,
      unit: shipment.unit,
      offerValue: formatMoney(pricing.active.offer, shipment.currency),
      incoterm: shipment.incoterm,
      destination: shipment.destination,
      paymentTerms: shipment.paymentTerms,
      customNotes,
      refNum,
      formattedDateId,
      formattedDateEn,
      attachmentsList,
    }),
    [
      docType,
      tone,
      prospectCompany,
      prospectCountry,
      shipment.exporter,
      shipment.signatoryName,
      shipment.product,
      shipment.hsCode,
      shipment.quantity,
      shipment.unit,
      pricing.active.offer,
      shipment.currency,
      shipment.incoterm,
      shipment.destination,
      shipment.paymentTerms,
      customNotes,
      refNum,
      formattedDateId,
      formattedDateEn,
      attachmentsList,
    ]
  );

  const generatedCopyId = useMemo(() => buildDraftCopyId(draftParams), [draftParams]);
  const generatedCopyEn = useMemo(() => buildDraftCopyEn(draftParams), [draftParams]);

  // Active Subject & Body according to language and user overrides
  const activeSubjectId = customSubjectId || generatedCopyId.subject;
  const activeBodyId = customBodyId || generatedCopyId.body;

  const activeSubjectEn = customSubjectEn || generatedCopyEn.subject;
  const activeBodyEn = customBodyEn || generatedCopyEn.body;

  // Active content currently shown in the editor
  const currentSubject = letterLang === "id" ? activeSubjectId : activeSubjectEn;
  const currentBody = letterLang === "id" ? activeBodyId : activeBodyEn;

  // Simpan draf Bahasa Indonesia dan ubah ke Bahasa Inggris resmi ekspor
  const handleSaveAndChangeToEnglish = () => {
    const freshEn = buildDraftCopyEn(draftParams);
    setCustomSubjectEn(freshEn.subject);
    setCustomBodyEn(freshEn.body);
    setIsTranslated(true);
    setLetterLang("en");
    toast.success(isEn ? "Draft saved and switched to official English!" : "Draf disimpan dan otomatis diubah ke Bahasa Inggris!");
  };

  const handleResetIndonesianDraft = () => {
    setCustomSubjectId("");
    setCustomBodyId("");
    toast.info(isEn ? "Indonesian template draft reset." : "Draf Bahasa Indonesia dikembalikan ke format template awal.");
  };

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${currentSubject}\n\n${currentBody}`);
      toast.success(
        isEn
          ? "Letter draft copied to clipboard!"
          : letterLang === "en"
          ? "Draf Surat Ekspor (Bahasa Inggris) Berhasil Disalin!"
          : "Draf Surat (Bahasa Indonesia) Berhasil Disalin!"
      );
    } catch {
      toast.error(isEn ? "Failed to copy to clipboard." : "Gagal menyalin ke clipboard.");
    }
  };

  const handleSyncToBuyer = () => {
    if (prospectCompany.trim()) update("buyer", prospectCompany.trim());
    if (prospectCountry.trim()) update("buyerCountry", prospectCountry.trim());
    if (prospectEmail.trim()) update("buyerEmail", prospectEmail.trim());
    toast.success(isEn ? "Buyer details synced to active shipment" : "Data Buyer Disinkronkan ke Transaksi Aktif");
  };

  // Direktori Data Buyer Tersimpan (CRM Ekspor)
  const [savedBuyersList, setSavedBuyersList] = useState<{
    id: string;
    companyName: string;
    country: string;
    product: string;
    lastPoRef?: string;
    dealValue?: string;
    container?: string;
    status: string;
    savedAt: string;
    email?: string;
  }[]>(() => {
    try {
      const raw = localStorage.getItem("eksporflow_saved_buyers");
      if (raw) return JSON.parse(raw);
    } catch {}
    if (!isDemo) return [];
    return [
      {
        id: "buyer-seed-1",
        companyName: "Al-Barakah Global Trading",
        country: "Uni Emirat Arab",
        product: "Briket Arang Kelapa",
        lastPoRef: "INQ-2026/DXB/03",
        dealValue: "$42,600",
        container: "2 × 40HC",
        status: "Kargo Diterima & Lunas",
        savedAt: "24 Nov 2026",
      },
      {
        id: "buyer-seed-2",
        companyName: "Hamburg Roasters B.V.",
        country: "Belanda",
        product: "Biji Kakao Fermentasi Sulawesi",
        lastPoRef: "PO-2026/DEU/12",
        dealValue: "$71,250",
        container: "1 × 40HC",
        status: "Kargo Diterima & Lunas",
        savedAt: "21 Nov 2026",
      },
      {
        id: "buyer-seed-3",
        companyName: "Marubeni Specialty Foods",
        country: "Jepang",
        product: "Kopi Arabika Gayo Grade 1",
        lastPoRef: "PO-2026/TYO/04",
        dealValue: "$112,000",
        container: "1 × 40HC",
        status: "Kargo Diterima & Lunas",
        savedAt: "19 Nov 2026",
      },
      {
        id: "buyer-seed-4",
        companyName: "Olam International Ltd",
        country: "Singapura",
        product: "Kayu Manis Korintje A",
        lastPoRef: "PO-2026/SIN/01",
        dealValue: "$55,000",
        container: "1 × 20GP",
        status: "Kargo Diterima & Lunas",
        savedAt: "10 Nov 2026",
      },
    ];
  });

  useEffect(() => {
    const handleSyncEvent = () => {
      try {
        const raw = localStorage.getItem("eksporflow_saved_buyers");
        if (raw) setSavedBuyersList(JSON.parse(raw));
      } catch {}
    };
    window.addEventListener("eksporflow_buyer_saved", handleSyncEvent);
    return () => window.removeEventListener("eksporflow_buyer_saved", handleSyncEvent);
  }, []);

  const getLocalizedCountry = (countryStr: string) => {
    if (!isEn) return countryStr;
    const countryMap: Record<string, string> = {
      "Uni Emirat Arab": "United Arab Emirates",
      "Belanda": "Netherlands",
      "Jepang": "Japan",
      "Singapura": "Singapore",
      "Jerman": "Germany",
      "Amerika Serikat": "United States",
      "Korea Selatan": "South Korea",
      "Tiongkok": "China",
      "Inggris": "United Kingdom",
      "Australia": "Australia",
    };
    return countryMap[countryStr] || countryStr;
  };

  const handleSelectSavedBuyer = (buyerItem: any) => {
    const mappedCountry = isEn ? getLocalizedCountry(buyerItem.country) : buyerItem.country;
    updateDraft({
      prospectCompany: buyerItem.companyName,
      prospectCountry: mappedCountry,
      prospectEmail: buyerItem.email || `procurement@${buyerItem.companyName.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`,
      customNotes: isEn
        ? `Repeat order / follow up: ${buyerItem.product} (${buyerItem.container || "1 x 40HC"}). Ref PO: ${buyerItem.lastPoRef || "-"}`
        : `Repeat order / follow up: ${buyerItem.product} (${buyerItem.container || "1 x 40HC"}). Ref PO kargo: ${buyerItem.lastPoRef || "-"}`,
    });
    if (update) {
      update("buyer", buyerItem.companyName);
      update("buyerCountry", mappedCountry);
    }
    toast.success(
      isEn
        ? `Loaded profile for ${buyerItem.companyName} (${mappedCountry}) into draft!`
        : `Data buyer ${buyerItem.companyName} (${buyerItem.country}) berhasil dimuat ke draf!`
    );
  };

  const handlePrintOrDownloadPDF = () => {
    window.print();
    toast.success(isEn ? "Opening print dialog / Save as PDF" : "Membuka dialog cetak / Simpan sebagai PDF");
  };

  const mailtoUrl = `mailto:${encodeURIComponent(prospectEmail)}?subject=${encodeURIComponent(
    activeSubjectEn
  )}&body=${encodeURIComponent(activeBodyEn)}`;

  const verifiedCount = checklist.length;

  return (
    <div className="module-stack" style={{ gap: 16 }}>
      {/* Compact Summary & Quick Actions Bar (no duplicate page heading) */}
      <section
        className="panel"
        style={{
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "#64748B" }}>
              {isEn ? "Active Offer" : "Penawaran Aktif"}
            </span>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <strong
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: "#0F172A",
                  letterSpacing: "-0.02em",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {formatMoney(pricing.active.offer, shipment.currency)}
              </strong>
              <span style={{ fontSize: 12, color: "#64748B" }}>
                {shipment.incoterm} ·{" "}
                {shipment.quantity > 0 ? shipment.quantity.toLocaleString("en-US") : "19.2"}{" "}
                {shipment.unit || "MT"}
              </span>
            </div>
          </div>

          <div
            style={{
              width: 1,
              height: 36,
              background: "#E2E8F0",
              flexShrink: 0,
            }}
            aria-hidden="true"
          />

          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "#64748B" }}>
              {isEn ? "Buyer Validation" : "Validasi Buyer"}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <strong
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: "#0F172A",
                  letterSpacing: "-0.02em",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {verifiedCount}/{BUYER_VALIDATION_CHECKS.length}
              </strong>
              <StatusPill tone={verifiedCount >= 4 ? "green" : "amber"}>
                {isEn
                  ? verifiedCount >= 4
                    ? "Criteria Met"
                    : "Complete Checks"
                  : verifiedCount >= 4
                  ? "Kriteria Terpenuhi"
                  : "Lengkapi Cek"}
              </StatusPill>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <button type="button" className="ef-hero-btn-primary" onClick={handleCopyDraft}>
            <Copy size={14} /> {isEn ? "Copy Letter" : "Salin Surat"} ({letterLang.toUpperCase()})
          </button>
          <a href={mailtoUrl} className="ef-hero-btn-ghost">
            <Mail size={14} /> {isEn ? "Open in Email (EN)" : "Buka di Email (EN)"}
          </a>
          <button
            type="button"
            className="ef-hero-btn-ghost"
            onClick={() => navigate("pricing")}
          >
            {isEn ? `Adjust ${shipment.incoterm} Price` : `Sesuaikan Harga ${shipment.incoterm}`}{" "}
            <ArrowRight size={13} />
          </button>
        </div>
      </section>

      {/* Grid 2 Kolom: Kiri (Draf Editor) & Kanan (Checklist & Kepatuhan) */}
      <div className="content-grid pretrans-grid">
        {/* ======================================================== */}
        {/* KOLOM KIRI: FORMULIR PROSPEK & DRAF SURAT                */}
        {/* ======================================================== */}
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">{isEn ? "Export correspondence" : "Korespondensi ekspor"}</span>
              <h3>{isEn ? "Quotation Draft & Documents" : "Draf Surat Penawaran & Dokumen"}</h3>
            </div>
            <button
              type="button"
              className="ghost-button"
              onClick={handleSyncToBuyer}
              title={isEn ? "Sync prospect data to active transaction" : "Salin data prospek ke transaksi aktif"}
            >
              <Database size={14} /> {isEn ? "Sync to Transaction" : "Sinkronkan ke Transaksi"}
            </button>
          </div>

          {/* Quick-fill from Saved Buyer Database (CRM Ekspor) */}
          {savedBuyersList.length > 0 && (
          <div
            style={{
              background: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: 8,
              padding: "10px 12px",
              marginBottom: 14,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Building2 size={14} style={{ color: "#2563EB" }} />
                <strong style={{ fontSize: "12px", color: "#1E293B" }}>
                  {isEn
                    ? `Saved Buyer Profiles (${savedBuyersList.length}) · Completed Shipments`
                    : `Data Buyer Tersimpan (${savedBuyersList.length}) · Hasil Selesai Kargo`}
                </strong>
              </div>
              <span style={{ fontSize: "10.5px", color: "#64748B" }}>
                {isEn
                  ? "Click buyer name to load into quotation form"
                  : "Klik nama buyer untuk langsung memuat ke formulir penawaran"}
              </span>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {savedBuyersList.map((b) => {
                const isSelected = prospectCompany === b.companyName;
                return (
                  <button
                    key={b.id || b.companyName}
                    type="button"
                    onClick={() => handleSelectSavedBuyer(b)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "4px 10px",
                      borderRadius: 99,
                      fontSize: "11px",
                      fontWeight: 600,
                      cursor: "pointer",
                      border: isSelected ? "1.5px solid #2563EB" : "1px solid #CBD5E1",
                      background: isSelected ? "#EFF6FF" : "#FFFFFF",
                      color: isSelected ? "#1D4ED8" : "#334155",
                      boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                      transition: "all 0.15s ease",
                    }}
                    title={isEn ? `Click to load profile for ${b.companyName} (${b.country})` : `Klik untuk memuat profil ${b.companyName} (${b.country})`}
                  >
                    <span>{b.companyName}</span>
                    <span style={{ fontSize: "10px", color: isSelected ? "#2563EB" : "#64748B" }}>
                      · {getLocalizedCountry(b.country)}
                    </span>
                    {b.status?.includes("Selesai") && (
                      <span style={{ color: "#10B981", fontSize: "11px", fontWeight: 700 }}>✓</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          <div className="form-grid two ef-form" style={{ marginBottom: 14 }}>
            <label>
              <span>{isEn ? "Buyer Company" : "Perusahaan Buyer"}</span>
              <input
                type="text"
                placeholder={isEn ? "Importer company name (e.g. Al-Mansoor Coffee Roastery)" : "Nama perusahaan importir (e.g. Al-Mansoor Coffee Roastery)"}
                value={prospectCompany}
                onChange={(e) => updateDraft({ prospectCompany: e.target.value })}
              />
            </label>
            <label>
              <span>{isEn ? "Destination Country / Port" : "Negara / Pelabuhan Tujuan"}</span>
              <input
                type="text"
                placeholder={isEn ? "Country / destination port (e.g. Port of Tokyo, Japan)" : "Negara / pelabuhan (e.g. Jeddah Port, Saudi Arabia)"}
                value={prospectCountry}
                onChange={(e) => updateDraft({ prospectCountry: e.target.value })}
              />
            </label>
            <label>
              <span>{isEn ? "Buyer Email" : "Email Buyer"}</span>
              <input
                type="email"
                placeholder="procurement@buyer.com"
                value={prospectEmail}
                onChange={(e) => updateDraft({ prospectEmail: e.target.value })}
              />
            </label>
            <label>
              <span>{isEn ? "Special Notes (Optional)" : "Catatan Khusus (Opsional)"}</span>
              <input
                type="text"
                placeholder={isEn ? "Sample terms, MOQ, special packaging specs" : "Ketentuan sampel, MOQ, packing khusus GrainPro"}
                value={customNotes}
                onChange={(e) => updateDraft({ customNotes: e.target.value })}
              />
            </label>
          </div>

          {/* Controls: Jenis Surat & Format Bahasa */}
          <div className="pretrans-controls-row">
            <div>
              <span className="eyebrow" style={{ display: "block", marginBottom: 6 }}>
                {isEn ? "Document type" : "Jenis surat"}
              </span>
              <div className="space-segmented-track">
                {(
                  [
                    { id: "inquiry", label: "Inquiry" },
                    { id: "quotation", label: "Quotation" },
                    { id: "negotiation", label: isEn ? "Negotiation" : "Negosiasi" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`space-segmented-pill ${docType === item.id ? "active" : ""}`}
                    onClick={() => {
                      updateDraft({ docType: item.id });
                      setCustomSubjectId("");
                      setCustomBodyId("");
                      setCustomSubjectEn("");
                      setCustomBodyEn("");
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="eyebrow" style={{ display: "block", marginBottom: 6 }}>
                {isEn ? "Tone / Style" : "Format bahasa"}
              </span>
              <div className="space-segmented-track">
                {(
                  [
                    { id: "formal", label: "Formal" },
                    { id: "semi_formal", label: "Semi-Formal" },
                    { id: "casual", label: isEn ? "Casual / Brief" : "Ringkas" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`space-segmented-pill ${tone === item.id ? "active" : ""}`}
                    onClick={() => {
                      updateDraft({ tone: item.id });
                      setCustomSubjectId("");
                      setCustomBodyId("");
                      setCustomSubjectEn("");
                      setCustomBodyEn("");
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* KOTAK EDITOR DRAF SURAT EKSPOR (BERSIH & TERATUR)        */}
          {/* ======================================================== */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: "var(--radius)",
              padding: 16,
              marginTop: 14,
              boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
            }}
          >
            {/* Header Switcher: Segmented Pill + SATU Tombol Terjemahkan di Kanan */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 14,
                paddingBottom: 12,
                borderBottom: "1px solid #F1F5F9",
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  background: "#F1F5F9",
                  padding: 3,
                  borderRadius: 8,
                  gap: 3,
                }}
              >
                <button
                  type="button"
                  onClick={() => setLetterLang("id")}
                  style={{
                    padding: "5px 12px",
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    border: "none",
                    cursor: "pointer",
                    background: letterLang === "id" ? "#FFFFFF" : "transparent",
                    color: letterLang === "id" ? "#0F172A" : "#64748B",
                    boxShadow: letterLang === "id" ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    transition: "all 0.15s ease",
                  }}
                  title={isEn ? "Review draft in Indonesian" : "Review dan edit draf dalam Bahasa Indonesia"}
                >
                  <Eye size={13} style={{ color: letterLang === "id" ? "#2563EB" : "#64748B" }} />
                  <span>{isEn ? "Indonesian Draft" : "Review (Bahasa Indonesia)"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isTranslated) {
                      handleSaveAndChangeToEnglish();
                    } else {
                      setLetterLang("en");
                    }
                  }}
                  style={{
                    padding: "5px 12px",
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    border: "none",
                    cursor: "pointer",
                    background: letterLang === "en" ? "#FFFFFF" : "transparent",
                    color: letterLang === "en" ? "#0F172A" : "#64748B",
                    boxShadow: letterLang === "en" ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    transition: "all 0.15s ease",
                  }}
                  title={isEn ? "Official export letter in English ready to send" : "Surat resmi ekspor dalam Bahasa Inggris siap kirim"}
                >
                  <span>🇬🇧</span>
                  <span>{isEn ? "Official English" : "Bahasa Inggris"}</span>
                </button>
              </div>

              {/* Tombol Simpan */}
              <button
                type="button"
                onClick={
                  letterLang === "id"
                    ? handleSaveAndChangeToEnglish
                    : () => toast.success(isEn ? "English export letter draft saved!" : "Draf surat ekspor Bahasa Inggris tersimpan!")
                }
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  background: "#1D4ED8",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 6,
                  padding: "6px 14px",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "0 2px 6px rgba(29,78,216,0.24)",
                }}
                title={
                  letterLang === "id"
                    ? isEn ? "Save draft and switch to English" : "Simpan draf dan ubah ke Bahasa Inggris"
                    : isEn ? "Save English draft changes" : "Simpan perubahan draf Bahasa Inggris"
                }
              >
                <Save size={13} />
                <span>{isEn ? "Save" : "Simpan"}</span>
              </button>
            </div>

            {!draftActivated && !isDemo && !prospectCompany.trim() && !shipment.product?.trim() ? (
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px dashed #CBD5E1",
                  borderRadius: 10,
                  padding: "28px 20px",
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <FileText size={24} style={{ color: "#64748B" }} />
                <div>
                  <strong style={{ display: "block", fontSize: 14, color: "#0F172A", marginBottom: 4 }}>
                    {isEn ? "No Letter Draft Created Yet" : "Belum Ada Draf Surat Inquiry / Penawaran"}
                  </strong>
                  <span style={{ fontSize: 12.5, color: "#64748B" }}>
                    {isEn
                      ? "Fill in the buyer company above or click the button below to generate your letter template."
                      : "Isi data Perusahaan Buyer di atas atau klik tombol di bawah untuk mulai menyusun draf surat."}
                  </span>
                </div>
                <button
                  type="button"
                  className="space-btn-primary"
                  onClick={() => setDraftActivated(true)}
                  style={{ padding: "8px 16px", fontSize: 12.5, marginTop: 4 }}
                >
                  <FileText size={14} />
                  <span>{isEn ? "Create Letter Draft" : "Buat Draf Surat"}</span>
                </button>
              </div>
            ) : (
            <>
            {/* Input Subjek Surat */}
            <div style={{ marginBottom: 12 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: "#475569",
                  marginBottom: 4,
                }}
              >
                {isEn
                  ? `Subject: ${letterLang === "id" ? "(Review - Indonesian)" : "(Official Export - English)"}`
                  : `Subjek Surat ${letterLang === "id" ? "(Review - Bahasa Indonesia)" : "(Resmi Ekspor - Bahasa Inggris)"}:`}
              </label>
              <input
                type="text"
                value={letterLang === "id" ? activeSubjectId : activeSubjectEn}
                onChange={(e) => {
                  if (letterLang === "id") setCustomSubjectId(e.target.value);
                  else setCustomSubjectEn(e.target.value);
                }}
                className="form-control"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#0F172A",
                  background: "#F8FAFC",
                  border: "1px solid #CBD5E1",
                  borderRadius: 6,
                  padding: "7px 11px",
                }}
              />
            </div>

            {/* Textarea Isi Surat */}
            <div style={{ marginBottom: 14 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 5,
                }}
              >
                <label
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "#475569",
                  }}
                >
                  {isEn
                    ? `Letter Body ${letterLang === "id" ? "(Review & Edit)" : "(Ready to Send to Buyer)"}:`
                    : `Isi Surat ${letterLang === "id" ? "(Review & Edit Langsung)" : "(Siap Kirim ke Buyer)"}:`}
                </label>
                {letterLang === "id" && (
                  <button
                    type="button"
                    onClick={handleResetIndonesianDraft}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#64748B",
                      fontSize: 11.5,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      whiteSpace: "nowrap",
                    }}
                    title={isEn ? "Reset letter to default template" : "Kembalikan isi surat ke template awal"}
                  >
                    <RefreshCw size={11} /> {isEn ? "Reset Template" : "Reset Template"}
                  </button>
                )}
              </div>

              <textarea
                value={letterLang === "id" ? activeBodyId : activeBodyEn}
                onChange={(e) => {
                  if (letterLang === "id") setCustomBodyId(e.target.value);
                  else setCustomBodyEn(e.target.value);
                }}
                rows={14}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  fontFamily: "var(--font-sans)",
                  fontSize: 12.5,
                  lineHeight: 1.65,
                  color: "#0F172A",
                  background: "#F8FAFC",
                  border: "1px solid #CBD5E1",
                  borderRadius: 8,
                  padding: "12px 14px",
                  resize: "vertical",
                }}
                placeholder={isEn ? "Compose or edit quotation draft here..." : "Ketik atau edit draf surat di sini..."}
              />
            </div>
            </>
            )}

            {/* ======================================================== */}
            {/* GMAIL-STYLE COMPACT ATTACHMENT SECTION                   */}
            {/* ======================================================== */}
            <div
              style={{
                marginTop: 12,
                paddingTop: 12,
                borderTop: "1px solid #E2E8F0",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 8,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 600, color: "#334155" }}>
                  <Paperclip size={13} style={{ color: "#2563EB" }} />
                  <span>{isEn ? `Attached Documents (${attachedFiles.length}):` : `Lampiran Dokumen (${attachedFiles.length}):`}</span>
                </div>
                <span style={{ fontSize: 11, color: "#94A3B8" }}>{isEn ? "Max. 25 MB" : "Maks. 25 MB"}</span>
              </div>

              {/* Compact horizontal chips */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                {attachedFiles.map((file) => (
                  <div
                    key={file.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      background: "#F8FAFC",
                      border: "1px solid #CBD5E1",
                      borderRadius: 6,
                      padding: "4px 8px",
                      fontSize: 11.5,
                    }}
                  >
                    <FileText size={12} style={{ color: "#2563EB", flexShrink: 0 }} />
                    <span
                      style={{
                        fontWeight: 600,
                        color: "#0F172A",
                        maxWidth: 180,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={file.name}
                    >
                      {file.name}
                    </span>
                    <span style={{ color: "#64748B", fontSize: 10.5 }}>({file.size})</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(file.id)}
                      title={isEn ? "Remove attachment" : "Hapus lampiran"}
                      style={{
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        padding: 1,
                        color: "#94A3B8",
                        display: "flex",
                        alignItems: "center",
                        marginLeft: 2,
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Subtle preset links */}
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 11, color: "#64748B" }}>
                <span>{isEn ? "Quick add:" : "Tambah cepat:"}</span>
                <button
                  type="button"
                  onClick={() =>
                    handleAddPresetFile(
                      docType === "inquiry"
                        ? "Official_Export_Inquiry_INQ-2026.pdf"
                        : docType === "negotiation"
                        ? "Commercial_Negotiation_Agreement_NEG-2026.pdf"
                        : "Official_Commercial_Quotation_QUO-2026.pdf",
                      "168 KB"
                    )
                  }
                  style={{
                    background: "transparent",
                    border: "1px solid #CBD5E1",
                    borderRadius: 4,
                    padding: "2px 6px",
                    fontSize: 11,
                    color: "#2563EB",
                    cursor: "pointer",
                  }}
                >
                  {isEn ? "+ Official Letter" : "+ Surat Resmi"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddPresetFile(
                      `Technical_Spec_Sheet_${(shipment.product || "Export").replace(/\s+/g, "_")}.pdf`,
                      "115 KB"
                    )
                  }
                  style={{
                    background: "transparent",
                    border: "1px solid #CBD5E1",
                    borderRadius: 4,
                    padding: "2px 6px",
                    fontSize: 11,
                    color: "#059669",
                    cursor: "pointer",
                  }}
                >
                  {isEn ? "+ Quality Spec" : "+ Spec Mutu"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddPresetFile("Company_Profile_PT_Nusantara_Ekspor_Mandiri.pdf", "240 KB")
                  }
                  style={{
                    background: "transparent",
                    border: "1px solid #CBD5E1",
                    borderRadius: 4,
                    padding: "2px 6px",
                    fontSize: 11,
                    color: "#475569",
                    cursor: "pointer",
                  }}
                >
                  + Company Profile
                </button>
              </div>
            </div>

            {/* Bottom Action Bar (Satu Baris Bersih: Lampirkan di Kiri, Aksi di Kanan) */}
            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              {/* Hidden file input */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileInputChange}
                multiple
                style={{ display: "none" }}
              />

              {/* Kiri: Tombol Lampirkan */}
              <button
                type="button"
                className="space-btn-secondary"
                onClick={() => fileInputRef.current?.click()}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  background: "#FFFFFF",
                  border: "1px solid #CBD5E1",
                  borderRadius: 6,
                  padding: "6px 12px",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#0F172A",
                  cursor: "pointer",
                }}
              >
                <Paperclip size={13} style={{ color: "#2563EB" }} />
                <span>{isEn ? "Attach Files" : "Lampirkan Berkas"}</span>
              </button>

              {/* Kanan: Aksi Ekspor */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="save-button"
                  onClick={handleCopyDraft}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}
                >
                  <Copy size={13} /> {isEn ? "Copy Letter" : "Salin Surat"}
                </button>

                <a
                  href={mailtoUrl}
                  className="ghost-button"
                  style={{
                    textDecoration: "none",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    background: "#1D4ED8",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                  title={isEn ? "Open in email client with official English export draft" : "Buka di aplikasi email dengan draf Bahasa Inggris resmi"}
                >
                  <Send size={13} /> {isEn ? "Open in Email (EN)" : "Buka di Email (EN)"}
                </a>

                <button
                  type="button"
                  className="ghost-button"
                  onClick={handlePrintOrDownloadPDF}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}
                  title={isEn ? "Print or download document as PDF" : "Cetak atau Unduh Dokumen Surat sebagai PDF"}
                >
                  <Printer size={13} /> {isEn ? "Print / PDF" : "Cetak / PDF"}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ======================================================== */}
        {/* KOLOM KANAN: CHECKLIST, PARAMETER TRANSAKSI & PANDUAN    */}
        {/* ======================================================== */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Card 1: Checklist Validasi Legalitas Buyer */}
          <section className="panel panel-padding pretrans-check-card">
            <div className="panel-head">
              <div>
                <span className="eyebrow">{isEn ? "Buyer verification" : "Verifikasi buyer"}</span>
                <h3>{isEn ? "Importer Legality Checklist" : "Checklist Legalitas Importir"}</h3>
              </div>
              <StatusPill tone={verifiedCount >= 4 ? "green" : verifiedCount >= 2 ? "amber" : "red"}>
                {verifiedCount}/{BUYER_VALIDATION_CHECKS.length} {isEn ? "Verified" : "Terverifikasi"}
              </StatusPill>
            </div>

            <div className="module-stack" style={{ gap: 8, marginTop: 4 }}>
              {BUYER_VALIDATION_CHECKS.map((item) => {
                const checked = checklist.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className={`pretrans-check-item ${checked ? "done" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleChecklist(item.id)}
                    />
                    <div className="pretrans-check-content">
                      <div className="pretrans-check-header">
                        <span className="pretrans-check-title">
                          {isEn ? item.labelEn : item.labelId}
                        </span>
                        <span className="pretrans-check-tag">
                          {isEn ? item.tagEn : item.tagId}
                        </span>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>

          {/* Card 2: Ringkasan Parameter Komersial & Pembayaran Aman */}
          <section className="panel panel-padding" style={{ background: "#F8FAFC", border: "1px solid #E2E8F0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <ShieldCheck size={16} style={{ color: verifiedCount >= 4 ? "#10B981" : "#F59E0B" }} />
              <strong style={{ fontSize: 13, color: "#0F172A" }}>
                {isEn ? "Transaction Parameters & Forex Protection" : "Parameter Transaksi & Proteksi Devisa"}
              </strong>
            </div>

            <p style={{ margin: "0 0 12px", fontSize: 11.5, color: "#64748B", lineHeight: 1.5 }}>
              {isEn
                ? verifiedCount >= 4
                  ? "Importer legality has been verified safe. The commercial parameters below are ready for an official Sales Contract."
                  : "Ensure minimum 30% advance payment commitment and sanction-free destination port before confirming cargo stuffing schedule."
                : verifiedCount >= 4
                ? "Legalitas importir telah terverifikasi aman. Parameter penawaran di bawah siap dinaikkan ke Sales Contract resmi."
                : "Pastikan komitmen DP minimal 30% dan pelabuhan tujuan bebas sanksi sebelum menyetujui jadwal muat kargo."}
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 11.5, marginBottom: 12 }}>
              <div style={{ background: "#FFFFFF", padding: "8px 10px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                <span style={{ color: "#64748B", display: "block", fontSize: 10.5 }}>{isEn ? "Offer Value:" : "Nilai Penawaran:"}</span>
                <strong style={{ color: "#0F172A" }}>{formatMoney(pricing.active.offer, shipment.currency)}</strong>
              </div>
              <div style={{ background: "#FFFFFF", padding: "8px 10px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                <span style={{ color: "#64748B", display: "block", fontSize: 10.5 }}>{isEn ? "Export Volume:" : "Volume Ekspor:"}</span>
                <strong style={{ color: "#0F172A" }}>{shipment.quantity > 0 ? `${shipment.quantity} ${shipment.unit || "MT"}` : "19.2 MT (1 FCL)"}</strong>
              </div>
              <div style={{ background: "#FFFFFF", padding: "8px 10px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                <span style={{ color: "#64748B", display: "block", fontSize: 10.5 }}>{isEn ? "Payment Terms:" : "Syarat Pembayaran:"}</span>
                <strong style={{ color: "#0F172A" }}>{isEn ? "Min. 30% Advance T/T Required" : "DP 30% T/T Wajib"}</strong>
              </div>
              <div style={{ background: "#FFFFFF", padding: "8px 10px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                <span style={{ color: "#64748B", display: "block", fontSize: 10.5 }}>{isEn ? "Incoterm & Route:" : "Incoterm & Rute:"}</span>
                <strong style={{ color: "#0F172A" }}>{shipment.incoterm} ({shipment.destination || (isEn ? "Destination Port" : "Pelabuhan Tujuan")})</strong>
              </div>
            </div>

            <div style={{ background: "#FFFFFF", padding: "8px 10px", borderRadius: 6, border: "1px solid #E2E8F0", fontSize: 11 }}>
              <span style={{ color: "#64748B", display: "block", marginBottom: 2 }}>{isEn ? "Mandatory Export Docs:" : "Dokumen Wajib Ekspor:"}</span>
              <span style={{ color: "#0F172A", fontWeight: 600 }}>
                {isEn
                  ? "Commercial Invoice, Packing List, B/L, Certificate of Origin (e-SKA), Phytosanitary & Lab Analysis"
                  : "Commercial Invoice, Packing List, B/L, e-SKA, Fitosanitari & Lab Analisis"}
              </span>
            </div>
          </section>

          {/* Card 3: Panduan Negosiasi & Mitigasi Risiko Buyer (AI Trade Advisor) */}
          <section className="panel panel-padding" style={{ background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <ShieldCheck size={15} className="text-slate-700" />
              <strong style={{ fontSize: 12.5, color: "#0F172A" }}>{isEn ? "Safe Export Trade Guidelines" : "Panduan Transaksi Ekspor Aman"}</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11.5, color: "#475569", lineHeight: 1.6 }}>
              {isEn ? (
                <>
                  <li><strong>Avoid Open Account:</strong> For new buyers or brokers, never accept payment-after-arrival terms without an irrevocable bank L/C guarantee.</li>
                  <li><strong>Lock Quality Tolerance:</strong> State maximum 5% quality tolerance on quotations to prevent unilateral claims upon cargo discharge.</li>
                  <li><strong>Verify Documentation:</strong> Ensure all original attached files strictly match destination country import compliance.</li>
                </>
              ) : (
                <>
                  <li><strong>Hindari Open Account:</strong> Untuk buyer atau broker baru, jangan pernah menerima terms pelunasan setelah barang tiba tanpa jaminan bank L/C.</li>
                  <li><strong>Kunci Toleransi Mutu:</strong> Cantumkan toleransi mutu maks. 5% pada lembar penawaran untuk mencegah penalti sepihak saat kargo tiba.</li>
                  <li><strong>Verifikasi Dokumen:</strong> Pastikan seluruh berkas lampiran asli telah cocok dengan persyaratan kepabeanan negara buyer.</li>
                </>
              )}
            </ul>
          </section>

          {/* Action Button Stack */}
          <div className="pretrans-btn-stack" style={{ marginTop: 2 }}>
            <button type="button" className="save-button" onClick={() => navigate("documents")}>
              <Building2 size={14} /> {isEn ? "Issue PI / Contract →" : "Terbitkan PI / Kontrak →"}
            </button>
            <button type="button" className="ghost-button" onClick={() => navigate("compliance")}>
              {isEn ? "Check HS & Compliance →" : "Cek HS & Lartas →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
