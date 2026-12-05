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
    label: "Tagihan DP (PI)",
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
    label: "Scan Copy (T/T)",
    shortDesc: "Pelunasan CI, PL & B/L",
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

function formatBankDetailsBlock(shipment: Shipment, lang: "en" | "id"): string {
  const exporter = shipment.exporter || "PT Nusantara Ekspor Mandiri";
  const bankName = shipment.bankName || "PT. Bank Mandiri (Persero) Tbk";
  const bankSwift = shipment.bankSwift || "BMRIIDJA";
  const bankAcc = shipment.bankAccountNo || "152-00-9876543-2";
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
  variation?: number;
}): { subject: string; body: string } {
  const { presetId, lang, shipment, totalValue, dpPercent, variation = 0 } = params;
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
  const ref = shipment.reference || "EXP-001";
  const qtyLabel = `${formatNumber(shipment.quantity)} ${shipment.unit}`;
  const unitPriceLabel = formatMoney(shipment.unitPrice, currency);
  const totalLabel = formatMoney(totalValue, currency);
  const dpAmount = (totalValue * dpPercent) / 100;
  const balanceAmount = Math.max(0, totalValue - dpAmount);
  const bankName = shipment.bankName || "PT. Bank Mandiri (Persero) Tbk";
  const bankSwift = shipment.bankSwift || "BMRIIDJA";
  const bankAcc = shipment.bankAccountNo || "152-00-9876543-2";
  const signatory = shipment.signatoryName || "Export Director";
  const blNo = shipment.blNumber || "DRAFT-BL";
  const containerType = shipment.containerType || "40HC";
  const customNote = shipment.preTransactionData?.customNotes?.trim();

  if (presetId === "inquiry") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Perkenalan Pemasok Ekspor Indonesia — ${product} (${hsCode})`,
            body: `Yth. ${buyerPic} (${buyerCompany}),\n\nPerkenalkan, kami ${exporter}, eksportir langsung dari Indonesia untuk komoditas ${product} (HS Code: ${hsCode}).\n\nKami siap mendukung kebutuhan pasokan perusahaan Anda menuju ${port} dengan kapasitas hingga ${qtyLabel} (${containerType}) dan estimasi harga indikatif ${unitPriceLabel}/${shipment.unit} (${incoterm}).\n\nApakah tim pengadaan Anda sedang menjajaki pemasok baru untuk periode ini? Kami dapat segera mengirimkan profil perusahaan, spesifikasi mutu (CoA), dan sampel produk.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Indonesian Export Supplier Introduction — ${product} (HS ${hsCode})`,
            body: `Dear ${buyerPic},\n\nGreetings from ${exporter}, an Indonesian direct exporter specializing in ${product} (HS Code: ${hsCode}).\n\nWe can support regular shipments to ${port} at ${qtyLabel} (${containerType}) with indicative pricing around ${unitPriceLabel}/${shipment.unit} (${incoterm}).\n\nShould your sourcing team be evaluating reliable Indonesian suppliers this quarter, we would be pleased to share our product specifications (CoA), company profile, and evaluation samples.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Surat Minat & Perkenalan Pasokan Ekspor — ${product} [${ref}]`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nMelalui surat ini kami dari ${exporter} bermaksud memperkenalkan lini produk ekspor kami, ${product} (HS Code: ${hsCode}), untuk kebutuhan pasokan perusahaan Anda.\n\nRINGKASAN KAPASITAS PASOKAN:\n• Komoditas: ${product}\n• Kapasitas / Volume: ${qtyLabel} (${containerType})\n• Skema Pengiriman: ${incoterm} ${port}\n• Estimasi Harga Indikatif: ${unitPriceLabel} / ${shipment.unit}${customNote ? `\n\nCatatan:\n${customNote}` : ""}\n\nApabila Anda berminat, silakan sampaikan spesifikasi target dan jadwal kebutuhan agar kami dapat menyiapkan penawaran harga resmi (Quotation) beserta sampel produk.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Export Supply Inquiry & Introduction — ${product} [${ref}]`,
          body: `Dear ${buyerPic},\n\nWe are pleased to introduce ${exporter}, an export supplier from Indonesia offering ${product} (HS Code: ${hsCode}) for your commercial sourcing needs.\n\nSUPPLY OVERVIEW:\n• Product: ${product}\n• Capacity / Volume: ${qtyLabel} (${containerType})\n• Delivery Basis: ${incoterm} ${port}\n• Indicative Unit Price: ${unitPriceLabel} / ${shipment.unit}${customNote ? `\n\nNotes:\n${customNote}` : ""}\n\nIf this aligns with your procurement plan, please share your target specifications and delivery window so we can prepare a formal quotation and arrange samples.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (presetId === "quotation") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Penawaran Komersial ${incoterm} ${port} — ${product} (${totalLabel})`,
            body: `Yth. ${buyerPic},\n\nSesuai komunikasi kita, terlampir Quotation resmi untuk ${product} (${qtyLabel}) dengan total nilai ${totalLabel} (${incoterm} ${port}, harga satuan ${unitPriceLabel}/${shipment.unit}).\n\nSkema pembayaran yang kami tawarkan adalah ${shipment.paymentTerms || `${dpPercent}% DP (T/T), ${100 - dpPercent}% against Copy of B/L`}, berlaku 14 hari kalender. Mohon konfirmasi apabila sudah sesuai agar kami dapat segera menerbitkan Proforma Invoice.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Commercial Offer (${incoterm} ${port}) — ${product} (${totalLabel})`,
            body: `Dear ${buyerPic},\n\nAttached is our formal Export Quotation for ${product} (${qtyLabel}) at ${unitPriceLabel}/${shipment.unit}, totaling ${totalLabel} on ${incoterm} ${port} terms.\n\nPayment terms are ${shipment.paymentTerms || `${dpPercent}% Advance T/T, ${100 - dpPercent}% against Copy of B/L`}, valid for 14 calendar days. Please let us know if you would like to proceed with a Purchase Order so we can issue the Proforma Invoice.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Penawaran Harga Ekspor (${incoterm}) — ${product} [${ref}]`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nTerima kasih atas minat Anda terhadap produk ekspor kami. Bersama email ini kami lampirkan Surat Penawaran Resmi (Export Quotation) dengan rincian berikut:\n\n• Produk: ${product} (HS Code: ${hsCode})\n• Kuantitas: ${qtyLabel}\n• Harga Satuan: ${unitPriceLabel} / ${shipment.unit}\n• Total Penawaran (${incoterm} ${port}): ${totalLabel}\n• Syarat Pembayaran: ${shipment.paymentTerms || `${dpPercent}% DP (T/T), ${100 - dpPercent}% against Copy of B/L`}\n• Masa Berlaku: 14 hari kalender sejak tanggal terbit${customNote ? `\n\nCatatan Tambahan:\n${customNote}` : ""}\n\nApabila penawaran ini sesuai, silakan balas email ini atau kirimkan Purchase Order (PO) agar kami dapat segera menerbitkan Proforma Invoice.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Official Export Quotation (${incoterm} ${port}) — ${product} [${ref}]`,
          body: `Dear ${buyerPic},\n\nThank you for your inquiry. Please find attached our Official Export Quotation for your review:\n\n• Product: ${product} (HS Code: ${hsCode})\n• Quantity: ${qtyLabel}\n• Unit Price: ${unitPriceLabel} / ${shipment.unit}\n• Total Offer (${incoterm} ${port}): ${totalLabel}\n• Payment Terms: ${shipment.paymentTerms || `${dpPercent}% Advance T/T, ${100 - dpPercent}% against Scanned Copy of B/L`}\n• Validity: 14 calendar days from issue date${customNote ? `\n\nAdditional Notes:\n${customNote}` : ""}\n\nShould this offer meet your requirements, kindly reply with your Purchase Order (PO) so we may issue the formal Proforma Invoice promptly.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (presetId === "negotiation" || presetId === "pre_tx_followup") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Finalisasi Harga & Jadwal Pengiriman — ${product} [${ref}]`,
            body: `Yth. ${buyerPic},\n\nMenindaklanjuti diskusi penawaran ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}), kami terbuka untuk menyelaraskan detail akhir mengenai harga satuan, kemasan, maupun jadwal muat kontainer ${containerType}.\n\nMohon sampaikan target harga atau kebutuhan sampel dari tim Anda agar kita dapat mencapai kesepakatan dan mengunci jadwal pengapalan terdekat.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Finalizing Terms & Shipment Schedule — ${product} [${ref}]`,
            body: `Dear ${buyerPic},\n\nFollowing up on our quotation for ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}), we would be happy to align on final pricing, packaging specifications, or ${containerType} loading schedules.\n\nPlease share your target terms or sample requests so we can finalize the agreement and secure the earliest vessel space.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Negosiasi Harga, Sampel & Tindak Lanjut — ${product} [${ref}]`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nKami ingin menindaklanjuti penawaran harga ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}) yang sebelumnya kami sampaikan.\n\nPOIN YANG DAPAT DISESUAIKAN:\n• Optimasi muatan kontainer (${containerType}) dan spesifikasi kemasan\n• Pengiriman sampel evaluasi & Certificate of Analysis (CoA)\n• Skema pembayaran (${shipment.paymentTerms || `${dpPercent}% DP T/T, ${100 - dpPercent}% against B/L copy`})\n\nSilakan sampaikan masukan atau target penyesuaian dari tim Anda agar kita dapat segera memfinalisasi pesanan.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Negotiation & Follow-Up: Terms & Samples — ${product} [${ref}]`,
          body: `Dear ${buyerPic},\n\nWe are following up on our quotation for ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}) and would be glad to discuss your feedback.\n\nAREAS WE CAN ALIGN ON:\n• Container load optimization (${containerType}) and packaging format\n• Product sample dispatch & Certificate of Analysis (CoA)\n• Payment terms (${shipment.paymentTerms || `${dpPercent}% Advance T/T, ${100 - dpPercent}% against B/L copy`})\n\nPlease let us know your target adjustments so we can finalize the best arrangement for your shipment.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (presetId === "pi_dp_billing") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Tagihan DP ${dpPercent}% (${formatMoney(dpAmount, currency)}) — Proforma Invoice ${ref}`,
            body: `Yth. ${buyerPic},\n\nTerlampir Proforma Invoice untuk pesanan ${product} (${qtyLabel}, ${incoterm} ${port}). Total nilai pesanan adalah ${totalLabel}, dengan uang muka DP ${dpPercent}% sebesar ${formatMoney(dpAmount, currency)} dan sisa ${formatMoney(balanceAmount, currency)} saat salinan dokumen pengapalan terbit.\n\n${formatBankDetailsBlock(shipment, "id")}\n\nMohon kirimkan salinan SWIFT setelah transfer dilakukan agar produksi dan booking kontainer segera kami proses.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Down Payment Request (${dpPercent}% · ${formatMoney(dpAmount, currency)}) — PI Ref ${ref}`,
            body: `Dear ${buyerPic},\n\nAttached is our Proforma Invoice for ${product} (${qtyLabel}, ${incoterm} ${port}). Total order value is ${totalLabel}, with ${dpPercent}% down payment of ${formatMoney(dpAmount, currency)} due now and the ${100 - dpPercent}% balance (${formatMoney(balanceAmount, currency)}) payable upon shipping document copies.\n\n${formatBankDetailsBlock(shipment, "en")}\n\nPlease send the SWIFT remittance copy once processed so we can immediately initiate production and container booking.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Proforma Invoice & Penagihan Uang Muka (DP ${dpPercent}%) — ${ref}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nBersama email ini kami kirimkan Proforma Invoice (PDF terlampir) untuk pesanan ${product} (${qtyLabel}) dengan referensi ${ref}.\n\nRINGKASAN PENAGIHAN DP (${currency}):\n• Total Nilai Pesanan (${incoterm} ${port}): ${totalLabel}\n• Uang Muka / DP (${dpPercent}%): ${formatMoney(dpAmount, currency)}\n• Sisa Pelunasan (${100 - dpPercent}%): ${formatMoney(balanceAmount, currency)} (setelah salinan dokumen pengapalan)\n\nREKENING PEMBAYARAN (T/T):\n• Bank: ${bankName}\n• SWIFT Code: ${bankSwift}\n• Atas Nama: ${exporter}\n• No. Rekening: ${bankAcc}\n\nMohon kirimkan salinan bukti transfer (SWIFT copy) setelah pembayaran DP dilakukan agar kami dapat segera memulai produksi dan pemesanan kontainer.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Proforma Invoice & Down Payment Request (${dpPercent}% DP) — Ref ${ref}`,
          body: `Dear ${buyerPic},\n\nPlease find attached our Proforma Invoice (PDF) for your order of ${product} (${qtyLabel}), shipment reference ${ref}.\n\nDOWN PAYMENT SUMMARY (${currency}):\n• Total Order Value (${incoterm} ${port}): ${totalLabel}\n• Down Payment Due Now (${dpPercent}%): ${formatMoney(dpAmount, currency)}\n• Balance Upon Shipping Copy (${100 - dpPercent}%): ${formatMoney(balanceAmount, currency)}\n\nREMITTANCE BANK DETAILS (T/T):\n• Bank: ${bankName}\n• SWIFT / BIC: ${bankSwift}\n• Beneficiary: ${exporter}\n• Account No.: ${bankAcc}\n\nKindly share your SWIFT transfer confirmation once remitted so we can proceed immediately with production and vessel booking.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (presetId === "sc_review") {
    if (variation === 1) {
      return isId
        ? {
            subject: `Persetujuan Sales Contract (${ref}) — ${product}`,
            body: `Yth. ${buyerPic},\n\nKami kirimkan salinan elektronik Sales Contract untuk pesanan ${product} (${qtyLabel}, ${incoterm} ${port}, nilai ${totalLabel}).\n\nMohon review poin spesifikasi, jadwal pengiriman, dan ketentuan pembayaran. Jika sudah disetujui, mohon kirimkan kembali salinan yang telah ditandatangani dan distempel.\n\nHormat kami,\n${signatory}\n${exporter}`,
          }
        : {
            subject: `Sales Contract Review & Sign-Off (${ref}) — ${product}`,
            body: `Dear ${buyerPic},\n\nAttached is the electronic Sales Contract for ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}).\n\nPlease review the commercial terms and shipment schedule, and return a countersigned and stamped copy once approved so we can lock in the production slot.\n\nBest regards,\n${signatory}\n${exporter}`,
          };
    }
    return isId
      ? {
          subject: `Salinan Elektronik Sales Contract untuk Persetujuan — ${ref}`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nTerlampir salinan elektronik Sales Contract untuk transaksi ${product} (${qtyLabel}, ${incoterm} ${port}, nilai ${totalLabel}) dengan referensi ${ref}.\n\nMohon tinjau seluruh pasal kontrak (spesifikasi, jadwal pengapalan, syarat pembayaran, dan klausul arbitrase/keadaan kahar). Jika sudah sesuai, mohon kembalikan salinan yang telah ditandatangani dan distempel perusahaan Anda.\n\nCatatan: Dokumen terlampir adalah salinan elektronik untuk peninjauan; dokumen asli akan dikirimkan sesuai kebutuhan pengiriman.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Sales Contract (Electronic Copy) for Review & Signature — Ref ${ref}`,
          body: `Dear ${buyerPic},\n\nPlease find attached the electronic copy of our Sales Contract covering ${product} (${qtyLabel}, ${incoterm} ${port}, total value ${totalLabel}) under reference ${ref}.\n\nKindly review the commercial terms, shipment schedule, and legal clauses. If everything is in order, please return the countersigned and stamped copy at your earliest convenience.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  // tt_scanned_copy
  if (variation === 1) {
    return isId
      ? {
          subject: `Salinan Dokumen Pengapalan & Pelunasan ${formatMoney(balanceAmount, currency)} — B/L ${blNo}`,
          body: `Yth. ${buyerPic},\n\nKargo ${product} (${qtyLabel}) telah dimuat dengan B/L ${blNo}. Terlampir SCANNED COPY Commercial Invoice & Packing List untuk proses pelunasan sisa ${100 - dpPercent}% sebesar ${formatMoney(balanceAmount, currency)} dari total ${totalLabel}.\n\n${formatBankDetailsBlock(shipment, "id")}\n\nDokumen fisik asli akan segera kami kirim melalui kurir internasional (DHL/FedEx) atau Telex Release setelah bukti SWIFT diterima.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Scanned Shipping Copies & Balance Settlement (${formatMoney(balanceAmount, currency)}) — B/L ${blNo}`,
          body: `Dear ${buyerPic},\n\nYour shipment of ${product} (${qtyLabel}) has been loaded under B/L ${blNo}. Attached are the SCANNED COPIES of Commercial Invoice and Packing List for the ${100 - dpPercent}% balance settlement of ${formatMoney(balanceAmount, currency)} (total ${totalLabel}).\n\n${formatBankDetailsBlock(shipment, "en")}\n\nOriginal physical documents will be dispatched by international courier (DHL/FedEx) or processed via Telex Release upon receipt of your SWIFT confirmation.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }
  return isId
    ? {
        subject: `SCANNED COPY Dokumen Pengapalan & Tagihan Pelunasan T/T — ${ref} (B/L ${blNo})`,
        body: `Yth. ${buyerPic} (${buyerCompany}),\n\nKargo Anda untuk pesanan ${product} (${qtyLabel}) telah dimuat. Bersama ini kami lampirkan SALINAN DIGITAL (SCANNED COPY) Commercial Invoice, Packing List, dan salinan Bill of Lading (${blNo}) untuk proses pelunasan T/T.\n\nRINGKASAN PELUNASAN T/T (${currency}):\n• Total Nilai Faktur (${incoterm} ${port}): ${totalLabel}\n• DP Telah Diterima (${dpPercent}%): ${formatMoney(dpAmount, currency)}\n• Sisa Tagihan Pelunasan (${100 - dpPercent}%): ${formatMoney(balanceAmount, currency)}\n\nREKENING BANK EKSPORTIR:\n• Bank: ${bankName} (SWIFT: ${bankSwift})\n• Atas Nama: ${exporter} · No. Rek: ${bankAcc}\n\nCATATAN DOKUMEN FISIK ASLI:\nDokumen terlampir adalah salinan digital (non-negotiable). Dokumen asli resmi (Original B/L, Certificate of Origin, dll.) akan segera kami kirim melalui kurir internasional (DHL/FedEx) atau diproses Telex Release setelah bukti transfer pelunasan T/T kami terima.\n\nHormat kami,\n${signatory}\n${exporter}`,
      }
    : {
        subject: `SCANNED COPY Shipping Documents & T/T Balance Settlement — ${ref} (B/L ${blNo})`,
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

  // Isi ulang subject & body setiap kali preset, bahasa, atau persentase DP berubah
  useEffect(() => {
    const generated = buildTemplateContent({
      presetId,
      lang,
      shipment,
      totalValue,
      dpPercent,
    });
    setSubject(generated.subject);
    setBodyText(generated.body);
  }, [presetId, lang, dpPercent, shipment.reference, shipment.buyer, shipment.product, totalValue]);

  useEffect(() => {
    setOutboxLog(readOutboxLog(shipment.reference));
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
    });
    setSubject(generated.subject);
    setBodyText(generated.body);
    toast.info("Template subjek & isi email dikembalikan ke data transaksi terkini.");
  };

  const handleGenerateAi = async () => {
    if (isGeneratingAi) return;
    setIsGeneratingAi(true);
    try {
      const purposeMap: Record<BuyerMailPresetId, string> = {
        inquiry: "Initial export supplier introduction and commercial inquiry to prospective overseas buyer",
        quotation: "Formal export price quotation offer attached as PDF",
        negotiation: "Commercial negotiation follow-up covering price alignment, samples, container load, and terms",
        pre_tx_followup: "Pre-transaction follow-up and sample coordination",
        pi_dp_billing: `Proforma Invoice and ${dpPercent}% Down Payment (T/T) request`,
        sc_review: "Electronic Sales Contract copy for review, approval, and countersignature",
        tt_scanned_copy: `Scanned copy shipping documents (CI, PL, B/L) for ${100 - dpPercent}% T/T balance settlement prior to courier dispatch of originals`,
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
        paymentTerms: shipment.paymentTerms || `${dpPercent}% DP T/T, ${100 - dpPercent}% against Copy of B/L`,
        dpPercent: isBillingPreset ? dpPercent : undefined,
        dpAmount: isBillingPreset ? formatMoney(dpAmount, currency) : undefined,
        balanceAmount: isBillingPreset ? formatMoney(balanceAmount, currency) : undefined,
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
          const bankBlock = formatBankDetailsBlock(shipment, lang);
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

      {/* 2. Clean 2-Column Workspace */}
      <div className="buyer-outbox-grid">
        {/* LEFT COLUMN: Composer, Attachments & Send Bar */}
        <section className="buyer-outbox-card">
          <div className="buyer-outbox-card-head">
            <div className="buyer-outbox-card-title-wrap">
              <Mail size={15} className="text-slate-500" />
              <h4>Tulis Email</h4>
              <span className="buyer-stage-pill">{activePreset.stage}</span>
            </div>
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

            {isBillingPreset && (
              <label className="buyer-field">
                <span>Uang Muka (DP)</span>
                <div className="buyer-dp-inline">
                  {[20, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      className={`buyer-dp-chip ${dpPercent === pct ? "active" : ""}`}
                      onClick={() => setDpPercent(pct)}
                    >
                      {pct}%
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={dpPercent}
                    onChange={(e) =>
                      setDpPercent(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                    }
                    className="buyer-dp-num"
                    aria-label="Persentase DP kustom"
                  />
                </div>
              </label>
            )}
          </div>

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
              rows={8}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Tulis pesan manual atau klik Generate AI untuk membuat draf otomatis..."
            />
          </div>

          {/* Symmetric 3x2 Attachments Box */}
          <div className="buyer-attachments-box">
            <div className="buyer-attachments-head">
              <div className="buyer-attachments-title-wrap">
                <span className="buyer-attachments-title">Lampiran PDF</span>
                <span className="buyer-attachments-count">
                  {totalAttachmentCount > 0 ? `${totalAttachmentCount} dipilih` : "Opsional"}
                </span>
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

            <div className="buyer-doc-grid">
              {ALL_ATTACHABLE_DOCS.map((doc) => {
                const checked = selectedDocs.includes(doc);
                const badge = docCanvasBadges[doc];
                return (
                  <div key={doc} className={`buyer-doc-item ${checked ? "selected" : ""}`}>
                    <label className="buyer-doc-item-check">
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
            </div>

            {uploadedFiles.length > 0 && (
              <div className="buyer-uploaded-list">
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

            <div className="buyer-options-row">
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
                <span>Catatan salinan non-fisik</span>
              </label>
            </div>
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

        {/* RIGHT COLUMN: Transaction Summary + Tabbed Preview/History */}
        <div className="buyer-outbox-side">
          <section className="buyer-outbox-card buyer-summary-card">
            <div className="buyer-summary-head">
              <h4>Ringkasan</h4>
              <span className={`buyer-summary-badge ${emailIsValid ? "ready" : "warn"}`}>
                {emailIsValid ? "Siap Kirim" : "Perlu Email"}
              </span>
            </div>

            <dl className="buyer-summary-list">
              <div className="buyer-summary-row">
                <dt>Tahap Deal</dt>
                <dd>
                  <span className="buyer-summary-stage">
                    {currentStageMeta.step}/7 · {currentStageMeta.shortLabelId}
                  </span>
                </dd>
              </div>
              <div className="buyer-summary-row">
                <dt>Buyer</dt>
                <dd>
                  {buyerCompany}
                  {buyerCountry ? <span className="buyer-summary-muted"> · {buyerCountry}</span> : null}
                </dd>
              </div>
              <div className="buyer-summary-row">
                <dt>Produk</dt>
                <dd>
                  {shipment.product || "—"}
                  <span className="buyer-summary-muted"> · {qtyLabel}</span>
                </dd>
              </div>
              <div className="buyer-summary-row">
                <dt>Tujuan</dt>
                <dd>
                  {incoterm} {destinationPort}
                </dd>
              </div>
              <div className="buyer-summary-row">
                <dt>Total Nilai</dt>
                <dd className="buyer-summary-amount">{totalLabel}</dd>
              </div>
              {isBillingPreset && (
                <div className="buyer-summary-split">
                  <div className="buyer-summary-split-cell">
                    <span>DP ({dpPercent}%)</span>
                    <strong>{formatMoney(dpAmount, currency)}</strong>
                  </div>
                  <div className="buyer-summary-split-cell">
                    <span>Sisa ({100 - dpPercent}%)</span>
                    <strong>{formatMoney(balanceAmount, currency)}</strong>
                  </div>
                </div>
              )}
              <div className="buyer-summary-row">
                <dt>Lampiran</dt>
                <dd>
                  {totalAttachmentCount > 0
                    ? `${totalAttachmentCount} file (${[...selectedDocs.map(getAttachableDocLabel), ...uploadedFiles.map((f) => f.filename)].slice(0, 2).join(", ")}${totalAttachmentCount > 2 ? ` +${totalAttachmentCount - 2}` : ""})`
                    : "Tanpa lampiran"}
                </dd>
              </div>
            </dl>

            <div className="buyer-summary-actions">
              {currentStageIndex < 3 ? (
                <button
                  type="button"
                  className="buyer-summary-action-btn primary"
                  onClick={handleMarkDeal}
                >
                  <CheckCircle2 size={13} />
                  <span>Tandai Deal (Kontrak &amp; DP)</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="buyer-summary-action-btn primary"
                  onClick={handleContinueToLogistics}
                >
                  <Truck size={13} />
                  <span>
                    {currentStageIndex === 3 ? "Lanjut ke Logistik" : "Logistik & Pengiriman"}
                  </span>
                  <ArrowRight size={12} />
                </button>
              )}
              <button
                type="button"
                className="buyer-summary-action-btn"
                onClick={openKanbanBoard}
                title="Lihat posisi transaksi di Papan Kanban Pipeline"
              >
                <LayoutGrid size={13} />
                <span>Kanban</span>
              </button>
            </div>
          </section>

          {/* Tabbed Preview / Outbox History */}
          <section className="buyer-outbox-card buyer-preview-card">
            <div className="buyer-side-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "preview"}
                className={`buyer-side-tab ${rightTab === "preview" ? "active" : ""}`}
                onClick={() => setRightTab("preview")}
              >
                Pratinjau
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
            </div>

            {rightTab === "preview" ? (
              <div className="buyer-inbox-preview">
                <div className="buyer-inbox-meta">
                  <div><b>Kepada:</b> {toEmail.trim() || "—"}</div>
                  <div><b>Subjek:</b> {subject || "—"}</div>
                </div>
                <pre className="buyer-inbox-body">{bodyText}</pre>
                {totalAttachmentCount > 0 && (
                  <div className="buyer-inbox-atts">
                    {selectedDocs.map((doc) => (
                      <span key={doc} className="buyer-inbox-att-pill">
                        <Paperclip size={11} />
                        <span>
                          {markAsScannedCopy && doc !== "Quotation" && doc !== "Introduction Letter"
                            ? `SCANNED_COPY_${doc}.pdf`
                            : `${getAttachableDocLabel(doc)}.pdf`}
                        </span>
                      </span>
                    ))}
                    {uploadedFiles.map((file) => (
                      <span key={file.id} className="buyer-inbox-att-pill">
                        <Paperclip size={11} />
                        <span>{file.filename}</span>
                      </span>
                    ))}
                  </div>
                )}
                {includeNonPhysicalNotice && (
                  <div className="buyer-inbox-disclaimer">
                    Salinan digital non-fisik — dokumen asli dikirim via kurir atau Telex Release.
                  </div>
                )}
              </div>
            ) : outboxLog.length === 0 ? (
              <div className="buyer-outbox-empty-box">
                <Clock size={18} className="text-slate-400" />
                <p className="buyer-outbox-empty">Belum ada pengiriman tercatat.</p>
              </div>
            ) : (
              <div className="buyer-outbox-history">
                {outboxLog.slice(0, 8).map((item) => (
                  <div key={item.id} className="buyer-outbox-log-row">
                    <div className="buyer-log-top">
                      <span className="buyer-log-preset">{item.presetLabel}</span>
                      <span className={`buyer-log-status ${item.mode}`}>
                        {item.mode === "resend" ? "Terkirim" : "Disiapkan"}
                      </span>
                    </div>
                    <div className="buyer-log-to">
                      {item.to} · {item.sentAt}
                    </div>
                    {item.attachments.length > 0 && (
                      <div className="buyer-log-atts">
                        {item.attachments.join(", ")}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
