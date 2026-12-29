import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Shipment } from "@shared/shipment";
import type { ScreenId } from "@shared/risk";
import { calculatePricing } from "@shared/pricing";
import { calculateDocumentItems, calculateDocumentTotals } from "@shared/documentEngine";
import { formatMoney, formatNumber } from "@shared/format";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  LayoutGrid,
  Loader2,
  Mail,
  Paperclip,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BANK_DETAILS_PLACEHOLDER } from "@shared/buyerEmailPrompt";
import {
  DEAL_PIPELINE_STAGES,
  advancePipelineStage,
  correspondencePresetToStage,
  derivePipelineStage,
  getDealStageIndex,
  getDealStageMeta,
  pipelineStageToShipmentStatus,
  type DealPipelineStageId,
} from "@shared/dealPipeline";
import { getDocCanvasBadgeMap } from "@/lib/docEditBridge";
import {
  blobToBase64,
  buildBuyerPdfAttachment,
  triggerBlobDownload,
  type BuyerAttachableDoc,
  type BuyerMailPresetId,
  type BuyerOutboxLogItem,
  type BuyerUploadedFile,
} from "@/lib/buyerMailUtils";

interface BuyerCorrespondenceModuleProps {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
}

interface PresetMeta {
  id: BuyerMailPresetId;
  stage: "Pra-Transaksi" | "Penagihan & Dokumen";
  label: string;
  shortDesc: string;
  defaultDocs: BuyerAttachableDoc[];
  defaultScannedCopy: boolean;
  defaultNonPhysicalNote: boolean;
}

type SafePaymentMethodId = "tt_dp" | "tt_advance" | "lc_sight" | "lc_confirmed" | "dp_sight";

interface SafePaymentMethodMeta {
  id: SafePaymentMethodId;
  label: string;
  selectLabel: string;
  shortLabel: string;
  safetyBadge: string;
  safeHintId: string;
  isLc: boolean;
  buildTermsText: (dpPercent: number, lang: "en" | "id") => string;
}

const SAFE_PAYMENT_METHODS: SafePaymentMethodMeta[] = [
  {
    id: "tt_dp",
    label: "T/T DP + Sisa Copy B/L",
    selectLabel: "T/T DP + Sisa Copy B/L",
    shortLabel: "T/T DP + Copy B/L",
    safetyBadge: "Aman",
    safeHintId: "DP diterima sebelum produksi; dokumen asli dikirim setelah pelunasan SWIFT.",
    isLc: false,
    buildTermsText: (dp, lang) =>
      lang === "id"
        ? `${dp}% DP T/T di muka, ${100 - dp}% setelah salinan B/L`
        : `${dp}% Advance T/T, ${100 - dp}% against Scanned Copy of B/L`,
  },
  {
    id: "tt_advance",
    label: "100% T/T di Muka (Advance)",
    selectLabel: "100% T/T di Muka (Advance)",
    shortLabel: "100% T/T Advance",
    safetyBadge: "Paling Aman",
    safeHintId: "Seluruh pembayaran diterima 100% di muka sebelum pengapalan.",
    isLc: false,
    buildTermsText: (_dp, lang) =>
      lang === "id"
        ? "100% Transfer Bank (T/T) di muka sebelum produksi/pengapalan"
        : "100% Telegraphic Transfer (T/T) in Advance prior to shipment",
  },
  {
    id: "lc_sight",
    label: "Irrevocable L/C at Sight (UCP 600)",
    selectLabel: "Irrevocable L/C at Sight · UCP 600",
    shortLabel: "L/C at Sight",
    safetyBadge: "Sangat Aman",
    safeHintId: "Pembayaran dijamin bank penerbit L/C saat dokumen pengapalan sesuai UCP 600.",
    isLc: true,
    buildTermsText: (_dp, lang) =>
      lang === "id"
        ? "100% Irrevocable Letter of Credit (L/C) at Sight — ICC UCP 600"
        : "100% Irrevocable Letter of Credit (L/C) at Sight — ICC UCP 600",
  },
  {
    id: "lc_confirmed",
    label: "Confirmed L/C at Sight (2 Bank)",
    selectLabel: "Confirmed L/C at Sight (2 Bank)",
    shortLabel: "Confirmed L/C",
    safetyBadge: "Paling Aman",
    safeHintId: "Dijamin dua bank (issuing + confirming bank) untuk mitigasi risiko negara/bank buyer.",
    isLc: true,
    buildTermsText: (_dp, lang) =>
      lang === "id"
        ? "100% Irrevocable & Confirmed L/C at Sight (Bank Konfirmasi) — ICC UCP 600"
        : "100% Irrevocable & Confirmed L/C at Sight by Prime Bank — ICC UCP 600",
  },
  {
    id: "dp_sight",
    label: "D/P at Sight / CAD (via Bank)",
    selectLabel: "D/P at Sight / CAD (via Bank)",
    shortLabel: "D/P at Sight (CAD)",
    safetyBadge: "Aman Terkendali",
    safeHintId: "Dokumen asli hanya diserahkan bank jika buyer telah melunasi tagihan di muka.",
    isLc: false,
    buildTermsText: (_dp, lang) =>
      lang === "id"
        ? "Documents Against Payment (D/P at Sight / CAD) melalui Bank"
        : "Documents Against Payment (D/P at Sight / CAD) via Collecting Bank",
  },
];

function inferSafePaymentMethod(paymentTerms?: string): SafePaymentMethodId {
  const raw = (paymentTerms || "").toLowerCase();
  if (raw.includes("confirmed") && (raw.includes("l/c") || raw.includes("lc") || raw.includes("letter of credit"))) {
    return "lc_confirmed";
  }
  if (raw.includes("l/c") || raw.includes("lc at sight") || raw.includes("letter of credit")) {
    return "lc_sight";
  }
  if (raw.includes("d/p") || raw.includes("cad") || raw.includes("documents against payment")) {
    return "dp_sight";
  }
  if (raw.includes("100%") && (raw.includes("advance") || raw.includes("muka"))) {
    return "tt_advance";
  }
  return "tt_dp";
}

function getSafePaymentMeta(id: SafePaymentMethodId): SafePaymentMethodMeta {
  return SAFE_PAYMENT_METHODS.find((m) => m.id === id) || SAFE_PAYMENT_METHODS[0];
}

const PRESETS: PresetMeta[] = [
  {
    id: "inquiry",
    stage: "Pra-Transaksi",
    label: "Perkenalan",
    shortDesc: "Surat perkenalan & balasan inquiry",
    defaultDocs: ["Introduction Letter"],
    defaultScannedCopy: false,
    defaultNonPhysicalNote: false,
  },
  {
    id: "quotation",
    stage: "Pra-Transaksi",
    label: "Penawaran",
    shortDesc: "Quotation resmi",
    defaultDocs: ["Quotation"],
    defaultScannedCopy: false,
    defaultNonPhysicalNote: false,
  },
  {
    id: "negotiation",
    stage: "Pra-Transaksi",
    label: "Negosiasi",
    shortDesc: "Tindak lanjut harga & sampel",
    defaultDocs: ["Quotation"],
    defaultScannedCopy: false,
    defaultNonPhysicalNote: false,
  },
  {
    id: "pi_dp_billing",
    stage: "Penagihan & Dokumen",
    label: "Tagihan (PI)",
    shortDesc: "Proforma Invoice",
    defaultDocs: ["Proforma Invoice"],
    defaultScannedCopy: false,
    defaultNonPhysicalNote: true,
  },
  {
    id: "sc_review",
    stage: "Penagihan & Dokumen",
    label: "Kontrak (SC)",
    shortDesc: "Sales Contract",
    defaultDocs: ["Sales Contract"],
    defaultScannedCopy: false,
    defaultNonPhysicalNote: true,
  },
  {
    id: "tt_scanned_copy",
    stage: "Penagihan & Dokumen",
    label: "Scan Copy",
    shortDesc: "Salinan CI, PL & B/L",
    defaultDocs: ["Commercial Invoice", "Packing List"],
    defaultScannedCopy: true,
    defaultNonPhysicalNote: true,
  },
];

const ALL_ATTACHABLE_DOCS: BuyerAttachableDoc[] = [
  "Introduction Letter",
  "Quotation",
  "Proforma Invoice",
  "Sales Contract",
  "Commercial Invoice",
  "Packing List",
  "Shipping Instruction",
];

function getAttachableDocLabel(doc: BuyerAttachableDoc): string {
  return doc === "Introduction Letter" ? "Surat Perkenalan" : doc;
}

function getOutboxStorageKey(ref: string): string {
  return `eksporflow:buyer-outbox:${ref || "default"}`;
}

function readOutboxLog(ref: string): BuyerOutboxLogItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(getOutboxStorageKey(ref));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOutboxLog(ref: string, items: BuyerOutboxLogItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getOutboxStorageKey(ref), JSON.stringify(items.slice(0, 30)));
  } catch {
    // Abaikan kuota storage penuh
  }
}

function formatBankDetailsBlock(
  shipment: Shipment,
  lang: "en" | "id",
  paymentMethod: SafePaymentMethodId = "tt_dp",
): string {
  const exporter = shipment.exporter || "PT Nusantara Ekspor Mandiri";
  const bankName = shipment.bankName || "PT. Bank Mandiri (Persero) Tbk";
  const bankSwift = shipment.bankSwift || "BMRIIDJA";
  const bankAcc = shipment.bankAccountNo || "152-00-9876543-2";
  const meta = getSafePaymentMeta(paymentMethod);
  if (meta.isLc) {
    return lang === "id"
      ? `BANK PENERUS (ADVISING BANK L/C):\n• Bank: ${bankName}\n• SWIFT Code: ${bankSwift}\n• Beneficiary: ${exporter}\n• Acuan Aturan: ICC UCP 600`
      : `ADVISING BANK DETAILS (FOR L/C OPENING):\n• Bank: ${bankName}\n• SWIFT / BIC: ${bankSwift}\n• Beneficiary: ${exporter}\n• Governing Rules: ICC UCP 600`;
  }
  if (paymentMethod === "dp_sight") {
    return lang === "id"
      ? `BANK PENAGIHAN (REMITTING BANK D/P):\n• Bank: ${bankName}\n• SWIFT Code: ${bankSwift}\n• Atas Nama: ${exporter}\n• No. Rekening: ${bankAcc}`
      : `REMITTING BANK DETAILS (D/P COLLECTION):\n• Bank: ${bankName}\n• SWIFT / BIC: ${bankSwift}\n• Beneficiary: ${exporter}\n• Account No.: ${bankAcc}`;
  }
  return lang === "id"
    ? `REKENING PEMBAYARAN (T/T):\n• Bank: ${bankName}\n• SWIFT Code: ${bankSwift}\n• Atas Nama: ${exporter}\n• No. Rekening: ${bankAcc}`
    : `REMITTANCE BANK DETAILS (T/T):\n• Bank: ${bankName}\n• SWIFT / BIC: ${bankSwift}\n• Beneficiary: ${exporter}\n• Account No.: ${bankAcc}`;
}

function buildTemplateContent(params: {
  presetId: BuyerMailPresetId;
  lang: "en" | "id";
  shipment: Shipment;
  totalValue: number;
  dpPercent: number;
  paymentMethod: SafePaymentMethodId;
  variation?: number;
}): { subject: string; body: string } {
  const { presetId, lang, shipment, totalValue, dpPercent, paymentMethod, variation = 0 } = params;
  const isId = lang === "id";
  const exporter = shipment.exporter || "PT Nusantara Ekspor Mandiri";
  const buyerCompany =
    shipment.buyer || shipment.preTransactionData?.prospectCompany || "Valued Buyer";
  const buyerPic = shipment.buyerPicName?.trim() || `${buyerCompany} Team`;
  const product = shipment.product || "Export Commodity";
  const hsCode = shipment.hsCode || "1702.90";
  const currency = shipment.currency || "USD";
  const incoterm = shipment.incoterm || "CIF";
  const port = shipment.destination || shipment.namedPlace || "Port of Destination";
  const pol = "Makassar / Tg. Priok, Indonesia";
  const rawRef = (shipment.reference || "").trim();
  const ref =
    rawRef && rawRef.toLowerCase() !== "transaksi ekspor"
      ? rawRef
      : shipment.poNumber?.trim() || product;
  const qtyLabel = `${formatNumber(shipment.quantity)} ${shipment.unit}`;
  const unitPriceLabel = formatMoney(shipment.unitPrice, currency);
  const totalLabel = formatMoney(totalValue, currency);
  const pricing = calculatePricing(shipment);
  const fobScenario = pricing.scenarios.find((s) => s.term === "FOB");
  const fobAmount = fobScenario?.offer || pricing.goods || totalValue;
  const insuranceAmt = shipment.insurance || 0;
  const freightAmt = shipment.freight || 0;
  const dpAmount = (totalValue * dpPercent) / 100;
  const balanceAmount = Math.max(0, totalValue - dpAmount);
  const bankName = shipment.bankName || "PT. Bank Mandiri (Persero) Tbk";
  const bankSwift = shipment.bankSwift || "BMRIIDJA";
  const bankAcc = shipment.bankAccountNo || "152-00-9876543-2";
  const signatory = shipment.signatoryName || "Export Manager";
  const signatoryRole = shipment.signatoryRole || (isId ? "Manajer Ekspor" : "Export Manager");
  const blNo = shipment.blNumber || "DRAFT-BL";
  const containerType = shipment.containerType || "40HC";
  const packageType = shipment.packageType || (isId ? "kemasan standar ekspor" : "export seaworthy cartons");
  const customNote = shipment.preTransactionData?.customNotes?.trim();
  const paymentMeta = getSafePaymentMeta(paymentMethod);
  const effectiveTerms = paymentMeta.buildTermsText(dpPercent, lang);
  const bankBlock = formatBankDetailsBlock(shipment, lang, paymentMethod);

  if (presetId === "inquiry") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Penawaran Pasokan ${product}`,
            body: `Yth. ${buyerPic} (${buyerCompany}),\n\nDengan senang hati kami memperkenalkan ${exporter}, produsen dan eksportir resmi dari Indonesia untuk komoditas ${product} (HS Code: ${hsCode}).\n\nTerlampir Surat Perkenalan kami beserta informasi spesifikasi produk dan skema perdagangan (${incoterm} ${port}, ${effectiveTerms}). Kami siap mendukung pengadaan Anda dengan mutu terbaik dan pengemasan standar ekspor (${packageType}, ${containerType}).\n\nApabila ada kebutuhan informasi lebih lanjut atau permintaan sampel, kami siap membantu dengan segera.\n\nHormat kami,\n${signatory}\n${signatoryRole}\n${exporter}`,
          }
        : {
            subject: `Export Supply Inquiry — ${product}`,
            body: `Dear ${buyerPic},\n\nWe are glad to introduce ${exporter}, an Indonesian manufacturer and exporter of ${product} (HS Code: ${hsCode}) with consistent export-grade quality.\n\nPlease find enclosed our Introduction Letter and product specifications, including our packaging standards (${packageType}, ${containerType}) and indicative commercial terms (${incoterm} ${port}, ${effectiveTerms}).\n\nShould we be of service in any way, please rest assured of our keen interest and prompt assistance.\n\nYours faithfully,\n${signatory}\n${signatoryRole}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Perkenalan Pemasok — ${product}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nDengan senang hati kami memperkenalkan perusahaan kami, ${exporter}, yang memproduksi serta mengekspor ${product} (HS Code: ${hsCode}) dengan kualitas tinggi dan spesifikasi ekspor terbaik.\n\nBersama surat ini kami lampirkan Surat Perkenalan serta rincian spesifikasi produk terbaru untuk menjadi bahan tinjauan Bapak/Ibu. Di dalamnya tercantum informasi mutu, pengemasan ekspor (${packageType}, ${containerType}), serta ketentuan komersial (${effectiveTerms}).\n\nApabila suatu saat Bapak/Ibu berkunjung ke Indonesia, kami mengundang Anda untuk meninjau fasilitas produksi kami secara langsung guna melihat kualitas bahan baku dan pengerjaan produk kami. Kami juga siap mengirimkan sampel evaluasi apabila diperlukan.${customNote ? `\n\nCatatan: ${customNote}` : ""}\n\nApabila ada hal yang dapat kami bantu, silakan hubungi kami kapan saja.\n\nHormat kami,\n${signatory}\n${signatoryRole}\n${exporter}`,
        }
      : {
          subject: `Supplier Introduction — ${product}`,
          body: `Dear ${buyerPic},\n\nWe are glad to introduce our company, ${exporter}, producing ${product} (HS Code: ${hsCode}) with high quality and export-grade specifications.\n\nWe are pleased to enclose our Introduction Letter and product catalogue details for your perusal. Inside, you will find our latest grading options, packaging details (${packageType}, ${containerType}), and particulars of our commercial terms (${effectiveTerms}).\n\nMay we suggest that the next time you are in Indonesia, you allow us to show you around our factory, where you would see for yourself the high-quality materials and workmanship put into our products. We can also arrange evaluation samples upon request.${customNote ? `\n\nNote: ${customNote}` : ""}\n\nIf we can be of service in any way, you may rest assured of our interest and help if you care to use it.\n\nYours faithfully,\n${signatory}\n${signatoryRole}\n${exporter}`,
        };
  }

  if (presetId === "quotation") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Penawaran ${incoterm} — ${product}`,
            body: `Yth. ${buyerPic},\n\nTerima kasih atas permintaan penawaran Anda. Bersama ini kami ajukan Quotation (Offersheet terlampir) untuk ${product} sebanyak ${qtyLabel} dengan harga total ${totalLabel} (${incoterm} ${port}, dasar FOB ${pol}: ${formatMoney(fobAmount, currency)}).\n\nKemasan: ${qtyLabel} dalam ${packageType} (${containerType}).\nPembayaran: ${effectiveTerms}.\n\nKami menantikan pesanan Anda dengan hormat.\n\nHormat kami,\n${exporter}\n${signatory} (${signatoryRole})`,
          }
        : {
            subject: `Commercial Offer (${incoterm}) — ${product}`,
            body: `Dear ${buyerPic},\n\nMany thanks for your enquiry. Please find attached our Offersheet / Quotation for ${product} (${qtyLabel} at ${unitPriceLabel}/${shipment.unit}), totaling ${totalLabel} on ${incoterm} ${port} terms (FOB ${pol}: ${formatMoney(fobAmount, currency)}).\n\nPacking: ${qtyLabel} in ${packageType} (${containerType}).\nPayment: ${effectiveTerms}.\n\nLooking forward to your valued order, meanwhile we remain,\n\nYours faithfully,\n${exporter}\n${signatory} (${signatoryRole})`,
          };
    }
    return isId
      ? {
          subject: `Quotation ${product} (${incoterm})`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nTerima kasih atas permintaan penawaran Bapak/Ibu. Dengan senang hati kami mengajukan penawaran harga (Offersheet / Quotation terlampir) untuk rincian berikut:\n\n• Barang: ${product} (HS Code: ${hsCode}) — ${qtyLabel} @ ${unitPriceLabel}/${shipment.unit}\n• Harga FOB ${pol}: ${formatMoney(fobAmount, currency)}${insuranceAmt > 0 ? `\n• Asuransi (Insurance): ${formatMoney(insuranceAmt, currency)}` : ""}${freightAmt > 0 ? `\n• Angkutan Laut ke ${port}: ${formatMoney(freightAmt, currency)}` : ""}\n• Total ${incoterm} ${port}: ${totalLabel}\n\nKETENTUAN PENAWARAN:\n• Kemasan (Packing): ${qtyLabel} dikemas dalam ${packageType} (${containerType})\n• Pengapalan (Shipment): 14–21 hari kerja setelah konfirmasi; kontainer laut, partial shipment tidak diizinkan, transhipment diizinkan\n• Pembayaran (Payment): ${effectiveTerms}${customNote ? `\n• Catatan: ${customNote}` : ""}\n\nKami menantikan pesanan berharga dari Bapak/Ibu dan senantiasa siap membantu.\n\nHormat kami,\n${exporter}\n${signatory} (${signatoryRole})`,
        }
      : {
          subject: `Export Quotation — ${product} (${incoterm})`,
          body: `Dear ${buyerPic},\n\nMany thanks for your enquiry. We are pleased to quote you the following price (Offersheet PDF attached):\n\n• Goods: ${product} (HS Code: ${hsCode}) — ${qtyLabel} @ ${unitPriceLabel}/${shipment.unit}\n• Total FOB ${pol}: ${formatMoney(fobAmount, currency)}\n\nPRICE BREAKDOWN:\n• FOB ${pol}: ${formatMoney(fobAmount, currency)}${insuranceAmt > 0 ? `\n• Insurance: ${formatMoney(insuranceAmt, currency)}` : ""}${freightAmt > 0 ? `\n• Freight to ${port}: ${formatMoney(freightAmt, currency)}` : ""}\n• Total ${incoterm} ${port}: ${totalLabel}\n\nPacking : ${qtyLabel} packed in ${packageType} (${containerType}).\nShipment : 14–21 working days. The cargo will be shipped in container by sea. Partial shipment is prohibited. Transhipment is allowed.\nPayment : ${effectiveTerms}.${customNote ? `\nNotes : ${customNote}` : ""}\n\nLooking forward to your valued order, meanwhile we remain,\n\nYours faithfully,\n${exporter}\n${signatory} (${signatoryRole})`,
        };
  }

  if (presetId === "negotiation" || presetId === "pre_tx_followup") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Finalisasi Order — ${product}`,
            body: `Yth. ${buyerPic} (${buyerCompany}),\n\nMenindaklanjuti negosiasi penawaran ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}), kami siap menyelaraskan detail akhir agar kesepakatan dapat segera difinalisasi.\n\nUntuk membantu mencapai harga yang sesuai bagi Anda, kami terbuka menyesuaikan volume pemesanan, kemasan (${packageType}, ${containerType}), atau skema pembayaran aman (${effectiveTerms}).\n\nMohon konfirmasi keputusan tim Anda agar kami dapat segera menerbitkan Sales Contract dan jadwal muat kontainer.\n\nHormat kami,\n${signatory}\n${signatoryRole}\n${exporter}`,
          }
        : {
            subject: `Finalizing Terms — ${product}`,
            body: `Dear ${buyerPic},\n\nFollowing up on our quotation negotiation for ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}), we appreciate your constructive feedback.\n\nWhile our quoted pricing reflects high-grade production standards, we would be pleased to discuss container volume optimization (${containerType}), packaging specifications (${packageType}), or aligned payment terms (${effectiveTerms}) to meet your target arrangement.\n\nKindly share your confirmation so we may prepare the Sales Contract and secure vessel space.\n\nYours faithfully,\n${signatory}\n${signatoryRole}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Tindak Lanjut Penawaran — ${product}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nTerima kasih banyak atas surat tanggapan Anda mengenai penawaran harga (${totalLabel}, ${incoterm} ${port}) serta sampel produk ${product}. Kami telah mempertimbangkan seluruh masukan Anda dengan saksama.\n\nKami tentu sangat berkeinginan memenuhi harapan Bapak/Ibu, namun mohon maaf saat ini penurunan harga dari penawaran yang telah disampaikan belum dapat dilakukan. Kualitas produk (${product}, HS Code: ${hsCode}) yang kami kirimkan merupakan mutu terbaik yang tersedia pada tingkat harga tersebut.\n\nMeski demikian, kami yakin dapat memasok kebutuhan Anda di masa mendatang dengan penyesuaian volume, spesifikasi, atau skema pembayaran (${effectiveTerms}) pada harga yang lebih sesuai bagi Anda.\n\nHormat kami,\n${signatory}\n${signatoryRole}\n${exporter}`,
        }
      : {
          subject: `Quotation Follow-Up — ${product}`,
          body: `Dear ${buyerPic},\n\nMany thanks for your letter regarding the price we quoted (${totalLabel}, ${incoterm} ${port}) and the evaluation samples of ${product}. We have considered your comments carefully.\n\nWe are keen, of course, to meet your wishes, but regret that any reduction in the prices quoted is not possible at present. The quality submitted (${product}, HS Code: ${hsCode}) is the finest available at these prices.\n\nHowever, we believe we will be able to supply you in future orders—through volume scaling or aligned payment terms (${effectiveTerms})—at prices suitable to you.\n\nYours faithfully,\n${signatory}\n${signatoryRole}\n${exporter}`,
        };
  }

  if (presetId === "pi_dp_billing") {
    if (paymentMeta.isLc) {
      const isConfirmed = paymentMethod === "lc_confirmed";
      if (variation === 1) {
        return isId
          ? {
              subject: `PI & Pembukaan ${isConfirmed ? "Confirmed L/C" : "L/C at Sight"} — ${ref}`,
              body: `Yth. ${buyerPic},\n\nTerlampir Proforma Invoice untuk pesanan ${product} (${qtyLabel}, ${incoterm} ${port}) senilai ${totalLabel}.\n\nSesuai kesepakatan, pembayaran menggunakan ${effectiveTerms}. Mohon kirimkan draf pembukaan L/C (MT700 draft) sebelum diterbitkan secara resmi melalui advising bank berikut:\n\n${bankBlock}\n\nSetelah L/C diterima dan terverifikasi, produksi dan pemesanan kontainer segera kami jalankan.\n\nHormat kami,\n${signatory}\n${exporter}`,
            }
          : {
              subject: `PI & ${isConfirmed ? "Confirmed L/C" : "L/C at Sight"} Opening — ${ref}`,
              body: `Dear ${buyerPic},\n\nAttached is our Proforma Invoice for ${product} (${qtyLabel}, ${incoterm} ${port}) totaling ${totalLabel}.\n\nPer our agreed payment method (${effectiveTerms}), kindly share the MT700 L/C draft for review prior to formal issuance to our advising bank below:\n\n${bankBlock}\n\nUpon receipt of an operable L/C, we will immediately commence production and vessel booking.\n\nBest regards,\n${signatory}\n${exporter}`,
            };
      }
      return isId
        ? {
            subject: `Proforma Invoice & ${isConfirmed ? "Confirmed L/C" : "L/C at Sight"} — ${ref}`,
            body: `Yth. ${buyerPic} (${buyerCompany}),\n\nBersama email ini kami kirimkan Proforma Invoice (PDF terlampir) untuk pesanan ${product} (${qtyLabel}) dengan referensi ${ref}.\n\nRINGKASAN INSTRUMEN L/C (${currency}):\n• Total Nilai Kontrak (${incoterm} ${port}): ${totalLabel}\n• Skema Pembayaran: ${effectiveTerms}\n• Jangka Waktu Pencairan: At Sight (saat dokumen pengapalan sesuai UCP 600)${isConfirmed ? "\n• Konfirmasi Bank: L/C wajib dikonfirmasi oleh bank koresponden terkemuka" : ""}\n\n${bankBlock}\n\nMohon kirimkan salinan draf MT700 L/C untuk kami periksa kesesuaian klausulnya sebelum diterbitkan agar tidak terjadi discrepancy saat pengapalan.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Proforma Invoice & ${isConfirmed ? "Confirmed L/C" : "L/C at Sight"} — ${ref}`,
            body: `Dear ${buyerPic},\n\nPlease find attached our Proforma Invoice (PDF) for your order of ${product} (${qtyLabel}), shipment reference ${ref}.\n\nL/C PAYMENT SUMMARY (${currency}):\n• Total Order Value (${incoterm} ${port}): ${totalLabel}\n• Payment Terms: ${effectiveTerms}\n• Tenor: At Sight against complying presentation under ICC UCP 600${isConfirmed ? "\n• Bank Confirmation: Confirmed by an acceptable Prime Bank" : ""}\n\n${bankBlock}\n\nKindly send the draft MT700 L/C text for our pre-check before formal issuance so we can align all shipping clauses smoothly.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }

    if (paymentMethod === "tt_advance") {
      return isId
        ? {
            subject: `Proforma Invoice (100% T/T) — ${ref}`,
            body: `Yth. ${buyerPic} (${buyerCompany}),\n\nBersama email ini kami lampirkan Proforma Invoice untuk pesanan ${product} (${qtyLabel}, ${incoterm} ${port}) dengan referensi ${ref}.\n\nRINGKASAN PEMBAYARAN (100% T/T ADVANCE · ${currency}):\n• Total Tagihan: ${totalLabel}\n• Skema: ${effectiveTerms}\n\n${bankBlock}\n\nMohon kirimkan salinan SWIFT setelah transfer dilakukan agar kami segera memulai persiapan kargo dan pemesanan kapal.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Proforma Invoice (100% Advance T/T) — ${ref}`,
            body: `Dear ${buyerPic},\n\nPlease find attached our Proforma Invoice (PDF) for ${product} (${qtyLabel}, ${incoterm} ${port}) under reference ${ref}.\n\nPAYMENT SUMMARY (100% ADVANCE T/T · ${currency}):\n• Total Amount Due: ${totalLabel}\n• Terms: ${effectiveTerms}\n\n${bankBlock}\n\nKindly share your SWIFT remittance copy once transferred so we may proceed immediately with shipment preparation and vessel booking.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }

    if (paymentMethod === "dp_sight") {
      return isId
        ? {
            subject: `Proforma Invoice (D/P at Sight) — ${ref}`,
            body: `Yth. ${buyerPic} (${buyerCompany}),\n\nTerlampir Proforma Invoice untuk pesanan ${product} (${qtyLabel}, ${incoterm} ${port}) senilai ${totalLabel} dengan referensi ${ref}.\n\nSKEMA PEMBAYARAN (D/P AT SIGHT / CAD · ${currency}):\n• Total Nilai Pesanan: ${totalLabel}\n• Ketentuan: ${effectiveTerms} (dokumen pengapalan asli diserahkan bank pembeli setelah pelunasan penuh)\n\n${bankBlock}\n\nMohon konfirmasikan nama dan alamat SWIFT Collecting Bank Anda untuk kelancaran pengiriman dokumen bank-to-bank.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Proforma Invoice (D/P at Sight) — ${ref}`,
            body: `Dear ${buyerPic},\n\nPlease find attached our Proforma Invoice for ${product} (${qtyLabel}, ${incoterm} ${port}) totaling ${totalLabel} under reference ${ref}.\n\nPAYMENT ARRANGEMENT (D/P AT SIGHT / CAD · ${currency}):\n• Total Order Value: ${totalLabel}\n• Terms: ${effectiveTerms} (original shipping documents released against immediate payment via bank)\n\n${bankBlock}\n\nKindly confirm your Collecting Bank name and SWIFT code so we can prepare the bank-to-bank documentary collection channel.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }

    if (variation === 1) {
      return isId
        ? {
            subject: `Tagihan DP ${dpPercent}% — ${ref}`,
            body: `Yth. ${buyerPic},\n\nTerlampir Proforma Invoice untuk pesanan ${product} (${qtyLabel}, ${incoterm} ${port}). Total nilai pesanan adalah ${totalLabel}, dengan uang muka DP ${dpPercent}% sebesar ${formatMoney(dpAmount, currency)} dan sisa ${formatMoney(balanceAmount, currency)} saat salinan dokumen pengapalan terbit.\n\n${bankBlock}\n\nMohon kirimkan salinan SWIFT setelah transfer dilakukan agar produksi dan booking kontainer segera kami proses.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `PI Down Payment (${dpPercent}%) — ${ref}`,
            body: `Dear ${buyerPic},\n\nAttached is our Proforma Invoice for ${product} (${qtyLabel}, ${incoterm} ${port}). Total order value is ${totalLabel}, with ${dpPercent}% down payment of ${formatMoney(dpAmount, currency)} due now and the ${100 - dpPercent}% balance (${formatMoney(balanceAmount, currency)}) payable upon shipping document copies.\n\n${bankBlock}\n\nPlease send the SWIFT remittance copy once processed so we can immediately initiate production and container booking.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Proforma Invoice (DP ${dpPercent}%) — ${ref}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nBersama email ini kami kirimkan Proforma Invoice (PDF terlampir) untuk pesanan ${product} (${qtyLabel}) dengan referensi ${ref}.\n\nRINGKASAN PENAGIHAN DP (${currency}):\n• Total Nilai Pesanan (${incoterm} ${port}): ${totalLabel}\n• Uang Muka / DP (${dpPercent}%): ${formatMoney(dpAmount, currency)}\n• Sisa Pelunasan (${100 - dpPercent}%): ${formatMoney(balanceAmount, currency)} (setelah salinan dokumen pengapalan)\n\nREKENING PEMBAYARAN (T/T):\n• Bank: ${bankName}\n• SWIFT Code: ${bankSwift}\n• Atas Nama: ${exporter}\n• No. Rekening: ${bankAcc}\n\nMohon kirimkan salinan bukti transfer (SWIFT copy) setelah pembayaran DP dilakukan agar kami dapat segera memulai produksi dan pemesanan kontainer.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Proforma Invoice (${dpPercent}% DP) — ${ref}`,
          body: `Dear ${buyerPic},\n\nPlease find attached our Proforma Invoice (PDF) for your order of ${product} (${qtyLabel}), shipment reference ${ref}.\n\nDOWN PAYMENT SUMMARY (${currency}):\n• Total Order Value (${incoterm} ${port}): ${totalLabel}\n• Down Payment Due Now (${dpPercent}%): ${formatMoney(dpAmount, currency)}\n• Balance Upon Shipping Copy (${100 - dpPercent}%): ${formatMoney(balanceAmount, currency)}\n\nREMITTANCE BANK DETAILS (T/T):\n• Bank: ${bankName}\n• SWIFT / BIC: ${bankSwift}\n• Beneficiary: ${exporter}\n• Account No.: ${bankAcc}\n\nKindly share your SWIFT transfer confirmation once remitted so we can proceed immediately with production and vessel booking.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (presetId === "sc_review") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Persetujuan Kontrak — ${ref}`,
            body: `Yth. ${buyerPic},\n\nKami kirimkan salinan elektronik Sales Contract untuk pesanan ${product} (${qtyLabel}, ${incoterm} ${port}, nilai ${totalLabel}, pembayaran: ${effectiveTerms}).\n\nMohon review poin spesifikasi, jadwal pengiriman, dan ketentuan pembayaran. Jika sudah disetujui, mohon kirimkan kembali salinan yang telah ditandatangani dan distempel.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Contract Sign-Off — ${ref}`,
            body: `Dear ${buyerPic},\n\nAttached is the electronic Sales Contract for ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}, payment: ${effectiveTerms}).\n\nPlease review the commercial terms and shipment schedule, and return a countersigned and stamped copy once approved so we can lock in the production slot.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Sales Contract — ${ref}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nTerlampir salinan elektronik Sales Contract untuk transaksi ${product} (${qtyLabel}, ${incoterm} ${port}, nilai ${totalLabel}) dengan referensi ${ref}.\n\nKETENTUAN PEMBAYARAN DISETUJUI:\n• ${effectiveTerms}\n\nMohon tinjau seluruh pasal kontrak (spesifikasi, jadwal pengapalan, syarat pembayaran, dan klausul arbitrase/keadaan kahar). Jika sudah sesuai, mohon kembalikan salinan yang telah ditandatangani dan distempel perusahaan Anda.\n\nCatatan: Dokumen terlampir adalah salinan elektronik untuk peninjauan; dokumen asli akan dikirimkan sesuai kebutuhan pengiriman.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Sales Contract for Review — ${ref}`,
          body: `Dear ${buyerPic},\n\nPlease find attached the electronic copy of our Sales Contract covering ${product} (${qtyLabel}, ${incoterm} ${port}, total value ${totalLabel}) under reference ${ref}.\n\nAGREED PAYMENT TERMS:\n• ${effectiveTerms}\n\nKindly review the commercial terms, shipment schedule, and legal clauses. If everything is in order, please return the countersigned and stamped copy at your earliest convenience.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  // tt_scanned_copy — menyesuaikan otomatis dengan T/T DP, 100% T/T, L/C at Sight, atau D/P at Sight
  if (paymentMeta.isLc) {
    return isId
      ? {
          subject: `Copy Dokumen & L/C — ${ref}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nKargo pesanan ${product} (${qtyLabel}) telah dimuat ke kapal dengan referensi B/L ${blNo}. Terlampir SALINAN DIGITAL (SCANNED COPY) Commercial Invoice, Packing List, dan salinan B/L untuk arsip tim Anda.\n\nPRESENTASI DOKUMEN L/C (${currency}):\n• Total Nilai Faktur (${incoterm} ${port}): ${totalLabel}\n• Instrumen Pembayaran: ${effectiveTerms}\n• Status Dokumen Asli: Seluruh dokumen asli sesuai syarat L/C akan kami ajukan melalui Advising Bank ke Issuing Bank untuk pencairan pembayaran.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Scanned Docs & L/C Notice — ${ref}`,
          body: `Dear ${buyerPic},\n\nYour shipment of ${product} (${qtyLabel}) has sailed under B/L ${blNo}. Please find attached the non-negotiable SCANNED COPIES of Commercial Invoice, Packing List, and B/L copy for your advance records.\n\nL/C DOCUMENT PRESENTATION (${currency}):\n• Total Invoice Value (${incoterm} ${port}): ${totalLabel}\n• Payment Instrument: ${effectiveTerms}\n• Original Documents: Complying original shipping documents are being presented bank-to-bank via our Advising Bank under ICC UCP 600.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (paymentMethod === "dp_sight") {
    return isId
      ? {
          subject: `Copy Dokumen & D/P Bank — ${ref}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nKargo ${product} (${qtyLabel}) telah dimuat (B/L ${blNo}). Terlampir SALINAN DIGITAL Commercial Invoice, Packing List, dan B/L untuk verifikasi.\n\nPENAGIHAN D/P AT SIGHT (${currency}):\n• Total Nilai Tagihan: ${totalLabel}\n• Mekanisme: ${effectiveTerms}\n• Dokumen asli resmi akan dikirimkan langsung antarbank ke Collecting Bank Anda dan diserahkan setelah pembayaran diselesaikan.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Scanned Docs & D/P Notice — ${ref}`,
          body: `Dear ${buyerPic},\n\nYour order of ${product} (${qtyLabel}) has been shipped under B/L ${blNo}. Attached are the SCANNED COPIES of Commercial Invoice, Packing List, and B/L copy for verification.\n\nD/P AT SIGHT COLLECTION (${currency}):\n• Total Invoice Value: ${totalLabel}\n• Payment Terms: ${effectiveTerms}\n• Original shipping documents are being dispatched bank-to-bank to your Collecting Bank for release upon immediate payment.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (paymentMethod === "tt_advance") {
    return isId
      ? {
          subject: `Copy Dokumen Pengapalan — ${ref}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nKargo Anda untuk ${product} (${qtyLabel}) telah dimuat dengan B/L ${blNo}. Mengingat pembayaran 100% T/T telah diterima penuh, berikut kami lampirkan SCANNED COPY Commercial Invoice, Packing List, dan salinan B/L untuk keperluan persiapan kepabeanan Anda.\n\nDokumen fisik asli resmi sedang disiapkan untuk dikirim melalui kurir internasional (DHL/FedEx) atau diproses Telex Release sesuai instruksi Anda.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Scanned Shipping Docs — ${ref}`,
          body: `Dear ${buyerPic},\n\nYour cargo of ${product} (${qtyLabel}) has been loaded under B/L ${blNo}. As 100% Advance T/T payment is already settled in full, please find attached the SCANNED COPIES of Commercial Invoice, Packing List, and B/L copy for your import clearance preparation.\n\nOriginal physical documents are being dispatched via international courier (DHL/FedEx) or processed for Telex Release per your instruction.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (variation === 1) {
    return isId
      ? {
          subject: `Copy Dokumen & Pelunasan — ${blNo}`,
          body: `Yth. ${buyerPic},\n\nKargo ${product} (${qtyLabel}) telah dimuat dengan B/L ${blNo}. Terlampir SCANNED COPY Commercial Invoice & Packing List untuk proses pelunasan sisa ${100 - dpPercent}% sebesar ${formatMoney(balanceAmount, currency)} dari total ${totalLabel}.\n\n${bankBlock}\n\nDokumen fisik asli akan segera kami kirim melalui kurir internasional (DHL/FedEx) atau Telex Release setelah bukti SWIFT diterima.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Scanned Docs & Settlement — ${blNo}`,
          body: `Dear ${buyerPic},\n\nYour shipment of ${product} (${qtyLabel}) has been loaded under B/L ${blNo}. Attached are the SCANNED COPIES of Commercial Invoice and Packing List for the ${100 - dpPercent}% balance settlement of ${formatMoney(balanceAmount, currency)} (total ${totalLabel}).\n\n${bankBlock}\n\nOriginal physical documents will be dispatched by international courier (DHL/FedEx) or processed via Telex Release upon receipt of your SWIFT confirmation.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }
  return isId
    ? {
        subject: `Copy Dokumen & Pelunasan T/T — ${ref}`,
        body: `Yth. ${buyerPic} (${buyerCompany}),\n\nKargo Anda untuk pesanan ${product} (${qtyLabel}) telah dimuat. Bersama ini kami lampirkan SALINAN DIGITAL (SCANNED COPY) Commercial Invoice, Packing List, dan salinan Bill of Lading (${blNo}) untuk proses pelunasan T/T.\n\nRINGKASAN PELUNASAN T/T (${currency}):\n• Total Nilai Faktur (${incoterm} ${port}): ${totalLabel}\n• DP Telah Diterima (${dpPercent}%): ${formatMoney(dpAmount, currency)}\n• Sisa Tagihan Pelunasan (${100 - dpPercent}%): ${formatMoney(balanceAmount, currency)}\n\nREKENING BANK EKSPORTIR:\n• Bank: ${bankName} (SWIFT: ${bankSwift})\n• Atas Nama: ${exporter} · No. Rek: ${bankAcc}\n\nCATATAN DOKUMEN FISIK ASLI:\nDokumen terlampir adalah salinan digital (non-negotiable). Dokumen asli resmi (Original B/L, Certificate of Origin, dll.) akan segera kami kirim melalui kurir internasional (DHL/FedEx) atau diproses Telex Release setelah bukti transfer pelunasan T/T kami terima.\n\nHormat kami,\n${signatory}\n${exporter}`,
      }
    : {
        subject: `Scanned Docs & T/T Balance — ${ref}`,
        body: `Dear ${buyerPic},\n\nPlease find attached the SCANNED COPY of our Commercial Invoice, Packing List, and Bill of Lading copy (${blNo}) for shipment reference ${ref} (${product}, ${qtyLabel}).\n\nT/T BALANCE SETTLEMENT SUMMARY (${currency}):\n• Total Invoice Value (${incoterm} ${port}): ${totalLabel}\n• Down Payment Received (${dpPercent}%): ${formatMoney(dpAmount, currency)}\n• Remaining Balance Due (${100 - dpPercent}%): ${formatMoney(balanceAmount, currency)}\n\nREMITTANCE BANK ACCOUNT:\n• Bank: ${bankName} (SWIFT: ${bankSwift})\n• Beneficiary: ${exporter} · Account No.: ${bankAcc}\n\nORIGINAL PHYSICAL DOCUMENTS NOTICE:\nThe attached files are non-negotiable electronic copies for settlement purposes only. Original hard-copy shipping documents (Original B/L, COO, etc.) will be dispatched via international courier (DHL/FedEx) or released via Telex Release immediately upon receipt of your T/T SWIFT confirmation.\n\nBest regards,\n${signatory}\n${exporter}`,
      };
}

export function BuyerCorrespondenceModule({
  shipment,
  update,
  navigate,
}: BuyerCorrespondenceModuleProps) {
  const pricing = useMemo(() => calculatePricing(shipment), [shipment]);
  const docTotals = useMemo(
    () => calculateDocumentTotals(calculateDocumentItems(shipment), shipment.currency || "USD"),
    [shipment],
  );
  const totalValue = docTotals.totalAmount || pricing.active.offer || shipment.quantity * shipment.unitPrice;

  const [presetId, setPresetId] = useState<BuyerMailPresetId>("pi_dp_billing");
  const [lang, setLang] = useState<"en" | "id">(
    String(shipment.previewLanguage || "").toLowerCase().includes("indo") ? "id" : "en",
  );
  const [dpPercent, setDpPercent] = useState<number>(30);
  const [paymentMethod, setPaymentMethod] = useState<SafePaymentMethodId>(() =>
    inferSafePaymentMethod(shipment.paymentTerms),
  );
  const [toEmail, setToEmail] = useState<string>(
    shipment.buyerEmail || shipment.preTransactionData?.prospectEmail || "",
  );
  const [ccEmail, setCcEmail] = useState<string>("");
  const [replyToEmail, setReplyToEmail] = useState<string>("official@indicoexport.com");
  const [selectedDocs, setSelectedDocs] = useState<BuyerAttachableDoc[]>(["Proforma Invoice"]);
  const [markAsScannedCopy, setMarkAsScannedCopy] = useState<boolean>(false);
  const [includeNonPhysicalNotice, setIncludeNonPhysicalNotice] = useState<boolean>(true);
  const [uploadedFiles, setUploadedFiles] = useState<BuyerUploadedFile[]>([]);
  const [subject, setSubject] = useState<string>("");
  const [bodyText, setBodyText] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);
  const [aiDraftCount, setAiDraftCount] = useState<number>(0);
  const [rightTab, setRightTab] = useState<"preview" | "history">("preview");
  const [lastFallbackNotice, setLastFallbackNotice] = useState<string | null>(null);
  const [outboxLog, setOutboxLog] = useState<BuyerOutboxLogItem[]>(() =>
    readOutboxLog(shipment.reference),
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePreset = useMemo(
    () => PRESETS.find((p) => p.id === presetId) || PRESETS[0],
    [presetId],
  );

  const currency = shipment.currency || "USD";
  const buyerCompany =
    shipment.buyer || shipment.preTransactionData?.prospectCompany || "Buyer Ekspor";
  const buyerCountry =
    shipment.buyerCountry || shipment.preTransactionData?.prospectCountry || "";
  const incoterm = shipment.incoterm || "CIF";
  const destinationPort = shipment.destination || shipment.namedPlace || "Port of Destination";
  const qtyLabel = `${formatNumber(shipment.quantity)} ${shipment.unit}`;
  const totalLabel = formatMoney(totalValue, currency);
  const dpAmount = (totalValue * dpPercent) / 100;
  const balanceAmount = Math.max(0, totalValue - dpAmount);
  const isBillingPreset = presetId === "pi_dp_billing" || presetId === "tt_scanned_copy";
  const paymentMeta = getSafePaymentMeta(paymentMethod);
  const showPaymentSelector = presetId !== "inquiry";
  const showDpControls = paymentMethod === "tt_dp" && isBillingPreset;

  const handlePaymentMethodChange = (nextMethod: SafePaymentMethodId) => {
    setPaymentMethod(nextMethod);
    const meta = getSafePaymentMeta(nextMethod);
    update("paymentTerms", meta.buildTermsText(dpPercent, "en"));
  };

  const [showExtraHeaders, setShowExtraHeaders] = useState(false);
  const [attMenuOpen, setAttMenuOpen] = useState(false);
  const attDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!attMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (attDropdownRef.current && !attDropdownRef.current.contains(e.target as Node)) {
        setAttMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [attMenuOpen]);

  const handleDpPercentChange = (nextDp: number) => {
    const clamped = Math.max(0, Math.min(100, nextDp));
    setDpPercent(clamped);
    if (paymentMethod === "tt_dp") {
      update("paymentTerms", getSafePaymentMeta("tt_dp").buildTermsText(clamped, "en"));
    }
  };

  // Alur Deal terhubung langsung ke Logistik & Pengiriman dan Papan Kanban Pipeline
  const currentPipelineStage = derivePipelineStage(shipment);
  const currentStageIndex = getDealStageIndex(currentPipelineStage);
  const currentStageMeta = getDealStageMeta(currentPipelineStage);

  const docCanvasBadges = useMemo(
    () => getDocCanvasBadgeMap(shipment.reference, ALL_ATTACHABLE_DOCS),
    [shipment.reference, shipment.docEditorContentVersion],
  );

  const syncPipelineStage = (stage: DealPipelineStageId, silent = false) => {
    const meta = getDealStageMeta(stage);
    const nextStatus = pipelineStageToShipmentStatus(stage, shipment.shipmentStatus);
    update("pipelineStage", stage);
    if (nextStatus !== shipment.shipmentStatus) {
      update("shipmentStatus", nextStatus);
    }
    if (!silent) {
      toast.success(`Tahap deal diperbarui ke ${meta.step}. ${meta.shortLabelId}`, {
        description: "Tersinkronisasi ke Logistik & Pengiriman serta Papan Kanban Pipeline.",
      });
    }
  };

  const handleSelectDealStage = (stage: DealPipelineStageId) => {
    syncPipelineStage(stage);
    const meta = getDealStageMeta(stage);
    if (meta.suggestedPreset) {
      const targetPreset = PRESETS.find((p) => p.id === meta.suggestedPreset);
      if (targetPreset) handleSelectPreset(targetPreset);
    }
  };

  const openKanbanBoard = () => {
    try {
      window.sessionStorage.setItem("eksporflow:open-transactions-tab", "kanban");
    } catch {
      // ignore
    }
    navigate("transactions");
  };

  const handleMarkDeal = () => {
    syncPipelineStage("contract");
    const piPreset = PRESETS.find((p) => p.id === "pi_dp_billing");
    if (piPreset) handleSelectPreset(piPreset);
  };

  const handleContinueToLogistics = () => {
    if (currentStageIndex < getDealStageIndex("production")) {
      syncPipelineStage("production", true);
    }
    toast.success("Transaksi dilanjutkan ke Logistik & Pengiriman");
    navigate("shipment");
  };

  // Isi ulang subject & body setiap kali preset, bahasa, metode bayar, atau persentase DP berubah
  useEffect(() => {
    const generated = buildTemplateContent({
      presetId,
      lang,
      shipment,
      totalValue,
      dpPercent,
      paymentMethod,
    });
    setSubject(generated.subject);
    setBodyText(generated.body);
  }, [presetId, lang, dpPercent, paymentMethod, shipment.reference, shipment.buyer, shipment.product, totalValue]);

  useEffect(() => {
    setOutboxLog(readOutboxLog(shipment.reference));
    setPaymentMethod(inferSafePaymentMethod(shipment.paymentTerms));
  }, [shipment.reference]);

  const handleSelectPreset = (preset: PresetMeta) => {
    setPresetId(preset.id);
    setSelectedDocs(preset.defaultDocs);
    setMarkAsScannedCopy(preset.defaultScannedCopy);
    setIncludeNonPhysicalNotice(preset.defaultNonPhysicalNote);
    setLastFallbackNotice(null);
  };

  const toggleDocAttachment = (doc: BuyerAttachableDoc) => {
    setSelectedDocs((prev) =>
      prev.includes(doc) ? prev.filter((item) => item !== doc) : [...prev, doc],
    );
  };

  const handleUploadExtraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const nextUploads: BuyerUploadedFile[] = [];
    for (const file of files) {
      if (file.size > 8 * 1024 * 1024) {
        toast.error(`File "${file.name}" melebihi batas 8 MB.`);
        continue;
      }
      try {
        const contentBase64 = await blobToBase64(file);
        nextUploads.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          filename: file.name,
          sizeBytes: file.size,
          contentType: file.type || "application/octet-stream",
          contentBase64,
        });
      } catch {
        toast.error(`Gagal membaca file "${file.name}".`);
      }
    }
    if (nextUploads.length > 0) {
      setUploadedFiles((prev) => [...prev, ...nextUploads]);
      toast.success(`${nextUploads.length} lampiran tambahan ditambahkan.`);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePreviewSinglePdf = async (doc: BuyerAttachableDoc) => {
    try {
      const { blob, filename, source } = await buildBuyerPdfAttachment(doc, shipment, {
        isId: lang === "id",
        markAsScannedCopy,
      });
      triggerBlobDownload(blob, filename);
      toast.success(
        source === "editor_canvas"
          ? `PDF "${filename}" diunduh sesuai hasil Mode Edit Dokumen Ekspor.`
          : `PDF "${filename}" diunduh untuk pratinjau.`,
      );
    } catch {
      toast.error(`Gagal membuat pratinjau PDF untuk ${doc}.`);
    }
  };

  const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail.trim());
  const hasBankReady = Boolean((shipment.bankAccountNo || "").trim() && (shipment.bankSwift || "").trim());
  const totalAttachmentCount = selectedDocs.length + uploadedFiles.length;

  const gmailComposeUrl = useMemo(() => {
    const params = new URLSearchParams({
      view: "cm",
      fs: "1",
      to: toEmail.trim(),
      su: subject.trim(),
      body: bodyText,
    });
    if (ccEmail.trim()) params.set("cc", ccEmail.trim());
    return `https://mail.google.com/mail/?${params.toString()}`;
  }, [toEmail, ccEmail, subject, bodyText]);

  const mailtoUrl = useMemo(() => {
    const params = new URLSearchParams({
      subject: subject.trim(),
      body: bodyText,
    });
    if (ccEmail.trim()) params.set("cc", ccEmail.trim());
    return `mailto:${encodeURIComponent(toEmail.trim())}?${params.toString()}`;
  }, [toEmail, ccEmail, subject, bodyText]);

  const handleCopyBody = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${bodyText}`);
      toast.success("Subjek dan isi email disalin ke clipboard.");
    } catch {
      toast.error("Gagal menyalin ke clipboard.");
    }
  };

  const handleSendEmail = async () => {
    if (!emailIsValid) {
      toast.error("Masukkan alamat email buyer yang valid terlebih dahulu.");
      return;
    }
    if (!subject.trim() || !bodyText.trim()) {
      toast.error("Subjek dan isi email tidak boleh kosong.");
      return;
    }

    // Simpan email buyer ke transaksi agar tersinkronisasi
    if (toEmail.trim() && toEmail.trim() !== shipment.buyerEmail) {
      update("buyerEmail", toEmail.trim());
    }

    setIsSending(true);
    setLastFallbackNotice(null);

    try {
      // 1. Generate seluruh lampiran PDF yang dipilih (otomatis memakai hasil Mode Edit / Snapshot bila ada)
      const generatedBlobs: { blob: Blob; filename: string; contentBase64: string }[] = [];
      for (const doc of selectedDocs) {
        const { blob, filename } = await buildBuyerPdfAttachment(doc, shipment, {
          isId: lang === "id",
          markAsScannedCopy,
        });
        const contentBase64 = await blobToBase64(blob);
        generatedBlobs.push({ blob, filename, contentBase64 });
      }

      const apiAttachments = [
        ...generatedBlobs.map((g) => ({
          filename: g.filename,
          contentBase64: g.contentBase64,
          contentType: "application/pdf",
        })),
        ...uploadedFiles.map((u) => ({
          filename: u.filename,
          contentBase64: u.contentBase64,
          contentType: u.contentType,
        })),
      ];

      const ccList = ccEmail
        .split(",")
        .map((item) => item.trim())
        .filter((item) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item));

      let delivered = false;
      let messageId: string | undefined;
      let fallbackReason: string | undefined;

      try {
        const response = await fetch("/api/send-buyer-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: toEmail.trim(),
            cc: ccList.length > 0 ? ccList : undefined,
            replyTo: replyToEmail.trim() || undefined,
            senderName: shipment.exporter || "EksporFlow Exporter",
            subject: subject.trim(),
            bodyText,
            reference: shipment.reference || "EXP-001",
            categoryLabel: activePreset.label,
            nonPhysicalDisclaimer: includeNonPhysicalNotice,
            attachments: apiAttachments,
          }),
        });

        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = (await response.json()) as {
            delivered?: boolean;
            messageId?: string;
            fallbackRequired?: boolean;
            error?: string;
          };
          if (response.ok && data.delivered) {
            delivered = true;
            messageId = data.messageId;
          } else {
            fallbackReason =
              data.error ||
              "Layanan pengiriman email server (RESEND_API_KEY) belum diaktifkan.";
          }
        } else {
          fallbackReason = "Endpoint email server belum aktif di lingkungan ini.";
        }
      } catch {
        fallbackReason = "Server email belum terhubung — beralih ke mode siap kirim via Gmail/Email Anda.";
      }

      const logItem: BuyerOutboxLogItem = {
        id: `outbox-${Date.now()}`,
        sentAt: new Date().toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
        presetId,
        presetLabel: activePreset.label,
        to: toEmail.trim(),
        cc: ccList.join(", ") || undefined,
        subject: subject.trim(),
        attachments: apiAttachments.map((a) => a.filename),
        mode: delivered ? "resend" : "client_fallback",
        messageId,
        reference: shipment.reference || "EXP-001",
      };

      const nextLog = [logItem, ...outboxLog];
      setOutboxLog(nextLog);
      saveOutboxLog(shipment.reference, nextLog);

      // Majukan tahap pipeline otomatis sesuai jenis surat yang dikirim
      const targetStage = correspondencePresetToStage(presetId);
      const nextStage = advancePipelineStage(currentPipelineStage, targetStage);
      if (nextStage !== currentPipelineStage || !shipment.pipelineStage) {
        syncPipelineStage(nextStage, true);
      }

      if (delivered) {
        toast.success(`Email berhasil dikirim ke ${toEmail.trim()}!`, {
          description: `${apiAttachments.length} lampiran PDF ikut terkirim ke inbox buyer.`,
        });
      } else {
        // Mode fallback: unduh otomatis semua PDF yang dibuat & arahkan ke Gmail/Mailto
        for (const item of generatedBlobs) {
          triggerBlobDownload(item.blob, item.filename);
        }
        setLastFallbackNotice(
          `${fallbackReason || "API email belum aktif."} Lampiran PDF sudah diunduh otomatis ke perangkat Anda — klik "Buka di Gmail" atau "Aplikasi Email" di bawah untuk langsung mengirimnya.`,
        );
        toast.info("PDF lampiran diunduh · Siap kirim lewat Gmail/Email Anda", {
          description:
            "Untuk pengiriman 1-klik langsung ke inbox buyer dari server, tambahkan RESEND_API_KEY di pengaturan server.",
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat menyiapkan email.";
      toast.error(msg);
    } finally {
      setIsSending(false);
    }
  };

  const resetTemplate = () => {
    const generated = buildTemplateContent({
      presetId,
      lang,
      shipment,
      totalValue,
      dpPercent,
      paymentMethod,
    });
    setSubject(generated.subject);
    setBodyText(generated.body);
    toast.info("Template subjek & isi email dikembalikan ke data transaksi terkini.");
  };

  const handleGenerateAi = async () => {
    if (isGeneratingAi) return;
    setIsGeneratingAi(true);
    try {
      const effectivePaymentTerms = paymentMeta.buildTermsText(dpPercent, lang);
      const purposeMap: Record<BuyerMailPresetId, string> = {
        inquiry: "Initial export supplier introduction and commercial inquiry to prospective overseas buyer",
        quotation: `Formal export price quotation offer (${effectivePaymentTerms}) attached as PDF`,
        negotiation: `Commercial negotiation follow-up covering price alignment, samples, container load, and safe payment terms (${effectivePaymentTerms})`,
        pre_tx_followup: "Pre-transaction follow-up and sample coordination",
        pi_dp_billing: paymentMeta.isLc
          ? `Proforma Invoice and ${paymentMeta.label} opening request (ICC UCP 600)`
          : paymentMethod === "tt_advance"
            ? "Proforma Invoice and 100% Advance T/T payment request"
            : paymentMethod === "dp_sight"
              ? "Proforma Invoice and D/P at Sight (CAD) documentary collection arrangement"
              : `Proforma Invoice and ${dpPercent}% Down Payment (T/T) request`,
        sc_review: `Electronic Sales Contract copy (${effectivePaymentTerms}) for review, approval, and countersignature`,
        tt_scanned_copy: paymentMeta.isLc
          ? "Scanned copy shipping documents (CI, PL, B/L) and notice of complying L/C presentation"
          : paymentMethod === "dp_sight"
            ? "Scanned copy shipping documents (CI, PL, B/L) and notice of D/P at Sight bank collection"
            : `Scanned copy shipping documents (CI, PL, B/L) for T/T settlement prior to courier dispatch of originals`,
      };

      const safeContext = JSON.stringify({
        exporter: shipment.exporter || "PT Nusantara Ekspor Mandiri",
        signatory: shipment.signatoryName || "Export Director",
        buyerCompany,
        buyerPic: shipment.buyerPicName || `${buyerCompany} Team`,
        buyerCountry,
        reference: shipment.reference || "EXP-001",
        product: shipment.product || "Export Commodity",
        hsCode: shipment.hsCode || "",
        quantity: qtyLabel,
        unitPrice: `${formatMoney(shipment.unitPrice, currency)} / ${shipment.unit}`,
        totalValue: totalLabel,
        incoterm: `${incoterm} ${destinationPort}`,
        containerType: shipment.containerType || "40HC",
        paymentMethod: paymentMeta.label,
        paymentTerms: effectivePaymentTerms,
        dpPercent: paymentMethod === "tt_dp" && isBillingPreset ? dpPercent : undefined,
        dpAmount: paymentMethod === "tt_dp" && isBillingPreset ? formatMoney(dpAmount, currency) : undefined,
        balanceAmount: paymentMethod === "tt_dp" && isBillingPreset ? formatMoney(balanceAmount, currency) : undefined,
        blNumber: presetId === "tt_scanned_copy" ? shipment.blNumber || "DRAFT-BL" : undefined,
        attachments: [...selectedDocs, ...uploadedFiles.map((f) => f.filename)],
        includeBankDetailsPlaceholder: isBillingPreset,
      });

      const response = await fetch("/api/draft-buyer-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: purposeMap[presetId] || activePreset.label,
          lang,
          context: safeContext,
        }),
      });

      const ct = response.headers.get("content-type") || "";
      if (response.ok && ct.includes("application/json")) {
        const data = (await response.json()) as { subject?: string; body?: string };
        if (data.subject && data.body) {
          const bankBlock = formatBankDetailsBlock(shipment, lang, paymentMethod);
          const hydratedBody = data.body.includes(BANK_DETAILS_PLACEHOLDER)
            ? data.body.replace(BANK_DETAILS_PLACEHOLDER, bankBlock)
            : data.body;
          setSubject(data.subject.trim());
          setBodyText(hydratedBody.trim());
          setAiDraftCount((c) => c + 1);
          toast.success("Pesan berhasil di-generate dengan AI.");
          return;
        }
      }

      // Fallback cerdas berbasis data transaksi aktif (berganti gaya setiap klik)
      const nextVariation = (aiDraftCount + 1) % 2;
      const smartDraft = buildTemplateContent({
        presetId,
        lang,
        shipment,
        totalValue,
        dpPercent,
        paymentMethod,
        variation: nextVariation,
      });
      setSubject(smartDraft.subject);
      setBodyText(smartDraft.body);
      setAiDraftCount((c) => c + 1);
      toast.success("Draf pesan otomatis disiapkan dari data transaksi.");
    } catch {
      const nextVariation = (aiDraftCount + 1) % 2;
      const smartDraft = buildTemplateContent({
        presetId,
        lang,
        shipment,
        totalValue,
        dpPercent,
        paymentMethod,
        variation: nextVariation,
      });
      setSubject(smartDraft.subject);
      setBodyText(smartDraft.body);
      setAiDraftCount((c) => c + 1);
      toast.success("Draf pesan otomatis disiapkan dari data transaksi.");
    } finally {
      setIsGeneratingAi(false);
    }
  };

  return (
    <div className="buyer-outbox-root">
      {/* 1. Sleek Single-Row Template & Language Bar */}
      <div className="buyer-outbox-topbar">
        <div className="buyer-outbox-tabs" role="tablist" aria-label="Jenis korespondensi">
          {PRESETS.map((preset, idx) => {
            const isActive = preset.id === presetId;
            return (
              <React.Fragment key={preset.id}>
                {idx === 3 && <span className="buyer-tab-sep" aria-hidden="true" />}
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`buyer-tab-btn ${isActive ? "active" : ""}`}
                  onClick={() => handleSelectPreset(preset)}
                >
                  {preset.label}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="buyer-outbox-topbar-right">
          <div className="buyer-outbox-lang-switch" role="group" aria-label="Bahasa surat">
            <button
              type="button"
              className={lang === "en" ? "active" : ""}
              onClick={() => setLang("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={lang === "id" ? "active" : ""}
              onClick={() => setLang("id")}
            >
              ID
            </button>
          </div>
        </div>
      </div>

      {/* 1b. Sleek 7-Stage Deal Flow Rail (Synced with Logistics & Kanban Pipeline) */}
      <div className="buyer-deal-rail" role="navigation" aria-label="Alur deal ekspor">
        <div className="buyer-deal-rail-steps">
          {DEAL_PIPELINE_STAGES.map((stage, idx) => {
            const isCurrent = stage.id === currentPipelineStage;
            const isDone = idx < currentStageIndex;
            return (
              <React.Fragment key={stage.id}>
                {idx > 0 && (
                  <span
                    className={`buyer-deal-connector ${idx <= currentStageIndex ? "done" : ""}`}
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  className={`buyer-deal-step ${isCurrent ? "current" : ""} ${isDone ? "done" : ""}`}
                  onClick={() => handleSelectDealStage(stage.id)}
                  title={`${stage.kanbanTitleId} · Klik untuk sinkron ke Logistik & Kanban`}
                >
                  <span className="buyer-deal-dot">
                    {isDone ? <Check size={10} strokeWidth={3} /> : stage.step}
                  </span>
                  <span className="buyer-deal-label">{stage.shortLabelId}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* 2. Clean 2-Column Layout: 60% Compose Editor (Left) + 40% Buyer Inbox Preview & History (Right) */}
      <div className="buyer-outbox-grid">
        {/* LEFT COLUMN (60%): Tulis Surat Editor */}
        <section className="buyer-outbox-card">
          <div className="buyer-outbox-card-head" style={{ borderBottom: "1px solid #F1F5F9", paddingBottom: 12, marginBottom: 14 }}>
            <div className="buyer-outbox-card-title-wrap">
              <Mail size={15} className="text-blue-600" />
              <h4>Tulis Surat</h4>
              <span className="buyer-stage-pill">{activePreset.stage}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                className="buyer-ghost-link"
                onClick={() => setShowExtraHeaders((prev) => !prev)}
                title="Tampilkan atau sembunyikan kolom Balas ke & CC"
              >
                <span>{showExtraHeaders ? "Sembunyikan CC" : "+ CC / Balas ke"}</span>
              </button>
              <button
                type="button"
                className="buyer-ghost-link"
                onClick={resetTemplate}
                title="Muat ulang teks standar dari data transaksi"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="buyer-form-grid">
            <label className="buyer-field">
              <span>Kepada</span>
              <input
                type="email"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                placeholder="email@buyer.com"
              />
            </label>

            {showPaymentSelector && (
              <div className="buyer-field">
                <div className="buyer-field-label-row">
                  <label htmlFor="buyer-payment-method" className="buyer-field-label">
                    Metode Pembayaran
                  </label>
                  <span className="buyer-payment-safe-pill">
                    <ShieldCheck size={11} />
                    <span>{paymentMeta.safetyBadge}</span>
                  </span>
                </div>
                <select
                  id="buyer-payment-method"
                  value={paymentMethod}
                  onChange={(e) => handlePaymentMethodChange(e.target.value as SafePaymentMethodId)}
                  className="buyer-payment-select"
                >
                  {SAFE_PAYMENT_METHODS.map((method) => (
                    <option key={method.id} value={method.id}>
                      {method.selectLabel}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showExtraHeaders && (
              <>
                <label className="buyer-field">
                  <span>Balas ke</span>
                  <input
                    type="email"
                    value={replyToEmail}
                    onChange={(e) => setReplyToEmail(e.target.value)}
                    placeholder="export@perusahaan.com"
                  />
                </label>

                <label className="buyer-field">
                  <span>CC</span>
                  <input
                    type="text"
                    value={ccEmail}
                    onChange={(e) => setCcEmail(e.target.value)}
                    placeholder="Opsional"
                  />
                </label>
              </>
            )}
          </div>

          {showPaymentSelector && paymentMethod === "tt_dp" && (
            <div className="buyer-payment-subbar">
              <div className="buyer-payment-dp-row">
                <span className="buyer-payment-dp-label">Uang Muka (DP):</span>
                <div className="buyer-dp-inline">
                  {[20, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      className={`buyer-dp-chip ${dpPercent === pct ? "active" : ""}`}
                      onClick={() => handleDpPercentChange(pct)}
                    >
                      {pct}%
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={dpPercent}
                    onChange={(e) => handleDpPercentChange(Number(e.target.value) || 0)}
                    className="buyer-dp-num"
                    aria-label="Persentase DP kustom"
                  />
                </div>
                <span className="buyer-payment-safe-hint">{paymentMeta.safeHintId}</span>
              </div>
            </div>
          )}

          <label className="buyer-field">
            <span>Subjek</span>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subjek email"
            />
          </label>

          <div className="buyer-field">
            <div className="buyer-field-label-row">
              <label htmlFor="buyer-correspondence-body" className="buyer-field-label">
                Pesan
              </label>
              <button
                type="button"
                className="buyer-ai-gen-btn"
                onClick={handleGenerateAi}
                disabled={isGeneratingAi}
                title="Buat draf subjek & pesan otomatis dengan AI berdasarkan data transaksi"
              >
                {isGeneratingAi ? (
                  <Loader2 size={12.5} className="animate-spin" />
                ) : (
                  <Sparkles size={12.5} />
                )}
                <span>{isGeneratingAi ? "Menyusun..." : "Generate AI"}</span>
              </button>
            </div>
            <textarea
              id="buyer-correspondence-body"
              rows={14}
              style={{ minHeight: 280 }}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Tulis pesan manual atau klik Generate AI untuk membuat draf otomatis..."
            />
          </div>

          {/* Compact Dropdown Attachments Bar */}
          <div className="buyer-attachments-box" style={{ padding: "10px 14px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 220, flexWrap: "wrap" }}>
                <span className="buyer-attachments-title" style={{ whiteSpace: "nowrap" }}>Lampiran PDF</span>

                <div ref={attDropdownRef} style={{ position: "relative", flex: 1, minWidth: 200 }}>
                  <button
                    type="button"
                    onClick={() => setAttMenuOpen((prev) => !prev)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      padding: "7px 12px",
                      background: "#FFFFFF",
                      border: attMenuOpen ? "1px solid #2563EB" : "1px solid #CBD5E1",
                      borderRadius: 8,
                      fontSize: 12.5,
                      fontWeight: 500,
                      color: "#0F172A",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {selectedDocs.length === 0
                        ? "Pilih dokumen PDF..."
                        : selectedDocs.length === 1
                          ? getAttachableDocLabel(selectedDocs[0])
                          : `${selectedDocs.length} dokumen dipilih (${selectedDocs.map(getAttachableDocLabel).slice(0, 2).join(", ")}${selectedDocs.length > 2 ? "..." : ""})`}
                    </span>
                    <ChevronDown
                      size={14}
                      style={{
                        color: "#64748B",
                        flexShrink: 0,
                        transform: attMenuOpen ? "rotate(180deg)" : "none",
                        transition: "transform 0.15s ease",
                      }}
                    />
                  </button>

                  {attMenuOpen && (
                    <div
                      style={{
                        position: "absolute",
                        top: "calc(100% + 6px)",
                        left: 0,
                        right: 0,
                        minWidth: 290,
                        background: "#FFFFFF",
                        border: "1px solid #E2E8F0",
                        borderRadius: 12,
                        boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.12), 0 4px 10px -4px rgba(15, 23, 42, 0.06)",
                        padding: 8,
                        zIndex: 40,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      {ALL_ATTACHABLE_DOCS.map((doc) => {
                        const checked = selectedDocs.includes(doc);
                        const badge = docCanvasBadges[doc];
                        return (
                          <div key={doc} className={`buyer-doc-item ${checked ? "selected" : ""}`} style={{ width: "100%" }}>
                            <label className="buyer-doc-item-check" style={{ flex: 1 }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleDocAttachment(doc)}
                              />
                              <span className="buyer-doc-item-name" title={getAttachableDocLabel(doc)}>
                                {getAttachableDocLabel(doc)}
                              </span>
                              {badge?.hasCustomEdit && (
                                <span
                                  className={`buyer-doc-sync-tag ${badge.isLockedSnapshot ? "locked" : ""}`}
                                  title={
                                    badge.isLockedSnapshot
                                      ? `Tersambung dengan Snapshot Rev ${badge.snapshotRev || 1} dari Dokumen Ekspor`
                                      : "Tersambung dengan hasil Mode Edit dari Dokumen Ekspor"
                                  }
                                >
                                  {badge.isLockedSnapshot ? `Rev ${badge.snapshotRev || 1}` : "Edit"}
                                </span>
                              )}
                            </label>
                            <button
                              type="button"
                              className="buyer-doc-item-dl"
                              onClick={() => handlePreviewSinglePdf(doc)}
                              title={`Unduh ${doc}.pdf`}
                              aria-label={`Unduh ${doc}.pdf`}
                            >
                              <Download size={12} />
                            </button>
                          </div>
                        );
                      })}

                      <div className="buyer-options-row" style={{ marginTop: 6, paddingTop: 8, borderTop: "1px solid #F1F5F9" }}>
                        <label className="buyer-option-toggle">
                          <input
                            type="checkbox"
                            checked={markAsScannedCopy}
                            onChange={(e) => setMarkAsScannedCopy(e.target.checked)}
                          />
                          <span>Cap SCANNED COPY</span>
                        </label>
                        <label className="buyer-option-toggle">
                          <input
                            type="checkbox"
                            checked={includeNonPhysicalNotice}
                            onChange={(e) => setIncludeNonPhysicalNotice(e.target.checked)}
                          />
                          <span>Catatan non-fisik</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                className="buyer-upload-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={12.5} />
                <span>Unggah File</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.docx"
                style={{ display: "none" }}
                onChange={handleUploadExtraFile}
              />
            </div>

            {selectedDocs.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                {selectedDocs.map((doc) => (
                  <span
                    key={doc}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "2px 8px",
                      borderRadius: 6,
                      background: "#EFF6FF",
                      border: "1px solid #BFDBFE",
                      color: "#1D4ED8",
                      fontSize: 11.5,
                      fontWeight: 500,
                    }}
                  >
                    <span>{getAttachableDocLabel(doc)}.pdf</span>
                    <button
                      type="button"
                      onClick={() => toggleDocAttachment(doc)}
                      aria-label={`Hapus ${getAttachableDocLabel(doc)}`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        border: "none",
                        background: "transparent",
                        color: "#1D4ED8",
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {uploadedFiles.length > 0 && (
              <div className="buyer-uploaded-list" style={{ marginTop: 8 }}>
                {uploadedFiles.map((file) => (
                  <div key={file.id} className="buyer-uploaded-item">
                    <span className="buyer-uploaded-name">
                      <Paperclip size={12} />
                      <span>{file.filename}</span>
                      <span className="buyer-uploaded-size">
                        {(file.sizeBytes / 1024).toFixed(0)} KB
                      </span>
                    </span>
                    <button
                      type="button"
                      className="buyer-uploaded-rm"
                      onClick={() =>
                        setUploadedFiles((prev) => prev.filter((item) => item.id !== file.id))
                      }
                      aria-label={`Hapus ${file.filename}`}
                    >
                      <Trash2 size={12.5} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Send Action Footer directly below Attachments */}
          <div className="buyer-send-footer">
            <div className="buyer-readiness-line">
              {emailIsValid ? (
                <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={14} className="text-amber-600 shrink-0" />
              )}
              <span>
                {emailIsValid
                  ? `Siap kirim ke ${toEmail.trim()} · ${totalAttachmentCount} lampiran`
                  : "Isi alamat email buyer di kolom Kepada untuk mengirim"}
              </span>
            </div>

            {!hasBankReady && isBillingPreset && (
              <div className="buyer-readiness-sub">
                <ShieldCheck size={13} className="text-slate-400 shrink-0" />
                <span>Periksa rekening bank &amp; SWIFT sebelum mengirim tagihan.</span>
              </div>
            )}

            {lastFallbackNotice && (
              <div className="buyer-fallback-banner">
                <p>{lastFallbackNotice}</p>
                <div className="buyer-fallback-actions">
                  <a
                    href={gmailComposeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="buyer-fallback-link primary"
                  >
                    <ExternalLink size={12} />
                    <span>Buka Gmail</span>
                  </a>
                  <a href={mailtoUrl} className="buyer-fallback-link">
                    <Mail size={12} />
                    <span>Email Lokal</span>
                  </a>
                </div>
              </div>
            )}

            <div className="buyer-send-bar">
              <button
                type="button"
                className="buyer-send-primary-btn"
                disabled={isSending || !emailIsValid}
                onClick={handleSendEmail}
              >
                <Send size={14} />
                <span>{isSending ? "Mengirim..." : "Kirim Email"}</span>
              </button>

              <div className="buyer-send-bar-secondary">
                <a
                  href={gmailComposeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="buyer-secondary-btn"
                >
                  <ExternalLink size={12.5} />
                  <span>Gmail</span>
                </a>
                <button type="button" className="buyer-secondary-btn" onClick={handleCopyBody}>
                  <Copy size={12.5} />
                  <span>Salin</span>
                </button>
                <button
                  type="button"
                  className="buyer-secondary-btn"
                  onClick={() => navigate("documents")}
                >
                  <FileText size={12.5} />
                  <span>Dokumen</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (40%): Buyer Inbox Preview & History (Distinct Dark Theme Surface) */}
        <div className="buyer-outbox-side">
          <section
            className="buyer-outbox-card buyer-preview-card buyer-preview-dark"
            style={{
              background: "linear-gradient(180deg, #0d223b 0%, #102b4c 55%, #0b1f36 100%)",
              borderColor: "rgba(147, 197, 253, 0.22)",
              color: "#E2E8F0",
            }}
          >
            <div className="buyer-side-tabs" role="tablist" style={{ borderBottom: "1px solid rgba(147, 197, 253, 0.18)", paddingBottom: 0, marginBottom: 14 }}>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "preview"}
                className={`buyer-side-tab ${rightTab === "preview" ? "active" : ""}`}
                onClick={() => setRightTab("preview")}
              >
                Pratinjau Inbox
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "history"}
                className={`buyer-side-tab ${rightTab === "history" ? "active" : ""}`}
                onClick={() => setRightTab("history")}
              >
                <span>Riwayat</span>
                <span className="buyer-side-tab-count">{outboxLog.length}</span>
              </button>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#93C5FD", background: "rgba(37, 99, 235, 0.22)", border: "1px solid rgba(96, 165, 250, 0.35)", padding: "2px 8px", borderRadius: 999, marginLeft: "auto", alignSelf: "center" }}>
                {rightTab === "preview" ? "Tampilan Buyer" : "Log Kirim"}
              </span>
            </div>

            {rightTab === "preview" ? (
              <div className="buyer-inbox-preview" style={{ background: "#133154", border: "1px solid rgba(147, 197, 253, 0.22)", borderRadius: 12, overflow: "hidden" }}>
                <div className="buyer-inbox-meta" style={{ background: "#0A1B30", color: "#CBD5E1", padding: "12px 16px", margin: 0, borderBottom: "1px solid rgba(147, 197, 253, 0.18)" }}>
                  <div><b style={{ color: "#93C5FD" }}>Kepada:</b> <span style={{ color: "#F8FAFC" }}>{toEmail.trim() || "—"}</span></div>
                  <div><b style={{ color: "#93C5FD" }}>Subjek:</b> <span style={{ color: "#F8FAFC" }}>{subject || "—"}</span></div>
                </div>
                <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
                <pre className="buyer-inbox-body" style={{ color: "#E2E8F0" }}>{bodyText}</pre>
                {totalAttachmentCount > 0 && (
                  <div className="buyer-inbox-atts">
                    {selectedDocs.map((doc) => (
                      <span
                        key={doc}
                        className="buyer-inbox-att-pill"
                        style={{ background: "#0D223B", borderColor: "rgba(147, 197, 253, 0.28)", color: "#93C5FD" }}
                      >
                        <Paperclip size={11} />
                        <span>
                          {markAsScannedCopy && doc !== "Quotation" && doc !== "Introduction Letter"
                            ? `SCANNED_COPY_${doc}.pdf`
                            : `${getAttachableDocLabel(doc)}.pdf`}
                        </span>
                      </span>
                    ))}
                    {uploadedFiles.map((file) => (
                      <span
                        key={file.id}
                        className="buyer-inbox-att-pill"
                        style={{ background: "#0D223B", borderColor: "rgba(147, 197, 253, 0.28)", color: "#93C5FD" }}
                      >
                        <Paperclip size={11} />
                        <span>{file.filename}</span>
                      </span>
                    ))}
                  </div>
                )}
                {includeNonPhysicalNotice && (
                  <div
                    className="buyer-inbox-disclaimer"
                    style={{ background: "rgba(10, 27, 48, 0.55)", borderColor: "rgba(147, 197, 253, 0.2)", color: "#93C5FD" }}
                  >
                    Salinan digital non-fisik — dokumen asli dikirim via kurir atau Telex Release.
                  </div>
                )}
                </div>
              </div>
            ) : outboxLog.length === 0 ? (
              <div className="buyer-outbox-empty-box" style={{ background: "#133154", borderColor: "rgba(147, 197, 253, 0.22)" }}>
                <Clock size={18} style={{ color: "#93C5FD" }} />
                <p className="buyer-outbox-empty" style={{ color: "#C3D8EE" }}>Belum ada pengiriman tercatat.</p>
              </div>
            ) : (
              <div className="buyer-outbox-history">
                {outboxLog.slice(0, 8).map((item) => (
                  <div key={item.id} className="buyer-outbox-log-row" style={{ background: "#133154", borderColor: "rgba(147, 197, 253, 0.22)" }}>
                    <div className="buyer-log-top">
                      <span className="buyer-log-preset" style={{ color: "#F8FAFC" }}>{item.presetLabel}</span>
                      <span className={`buyer-log-status ${item.mode}`}>
                        {item.mode === "resend" ? "Terkirim" : "Disiapkan"}
                      </span>
                    </div>
                    <div className="buyer-log-to" style={{ color: "#93C5FD" }}>
                      {item.to} · {item.sentAt}
                    </div>
                    {item.attachments.length > 0 && (
                      <div className="buyer-log-atts" style={{ color: "#C3D8EE" }}>
                        {item.attachments.join(", ")}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Compact Deal Action Footer inside Dark Right Card */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, paddingTop: 12, marginTop: 14, borderTop: "1px solid rgba(147, 197, 253, 0.18)" }}>
              <div style={{ fontSize: 12, color: "#93C5FD" }}>
                <strong style={{ color: "#F8FAFC" }}>{buyerCompany}</strong> · {totalLabel}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {currentStageIndex < 3 ? (
                  <button
                    type="button"
                    className="buyer-summary-action-btn primary"
                    onClick={handleMarkDeal}
                  >
                    <CheckCircle2 size={13} />
                    <span>Tandai Deal</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="buyer-summary-action-btn primary"
                    onClick={handleContinueToLogistics}
                  >
                    <Truck size={13} />
                    <span>Logistik</span>
                    <ArrowRight size={12} />
                  </button>
                )}
                <button
                  type="button"
                  className="buyer-summary-action-btn"
                  onClick={openKanbanBoard}
                  style={{ background: "#133154", borderColor: "rgba(147, 197, 253, 0.25)", color: "#E2E8F0" }}
                  title="Lihat posisi transaksi di Papan Kanban Pipeline"
                >
                  <LayoutGrid size={13} />
                  <span>Kanban</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
