import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Shipment } from "@shared/shipment";
import type { ScreenId } from "@shared/risk";
import { calculatePricing } from "@shared/pricing";
import { calculateDocumentItems, calculateDocumentTotals } from "@shared/documentEngine";
import { formatMoney, formatNumber } from "@shared/format";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Mail,
  Paperclip,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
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
    id: "quotation",
    stage: "Pra-Transaksi",
    label: "Penawaran",
    shortDesc: "Quotation resmi",
    defaultDocs: ["Quotation"],
    defaultScannedCopy: false,
    defaultNonPhysicalNote: false,
  },
  {
    id: "pre_tx_followup",
    stage: "Pra-Transaksi",
    label: "Follow-Up",
    shortDesc: "Negosiasi & sampel",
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
  "Quotation",
  "Proforma Invoice",
  "Sales Contract",
  "Commercial Invoice",
  "Packing List",
  "Shipping Instruction",
];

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

function buildTemplateContent(params: {
  presetId: BuyerMailPresetId;
  lang: "en" | "id";
  shipment: Shipment;
  totalValue: number;
  dpPercent: number;
}): { subject: string; body: string } {
  const { presetId, lang, shipment, totalValue, dpPercent } = params;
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
  const customNote = shipment.preTransactionData?.customNotes?.trim();

  if (presetId === "quotation") {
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

  if (presetId === "pre_tx_followup") {
    return isId
      ? {
          subject: `Tindak Lanjut Penawaran & Pengiriman Sampel — ${product} [${ref}]`,
          body: `Yth. ${buyerPic} (${buyerCompany}),\n\nKami ingin menindaklanjuti penawaran harga ${product} (${incoterm} ${port}, total ${totalLabel}) yang sebelumnya kami sampaikan.\n\nJika tim Anda memerlukan sampel produk, spesifikasi mutu (CoA), atau penyesuaian skema harga/volume kontainer (${shipment.containerType || "40HC"}), silakan beri tahu kami agar dapat segera kami siapkan.\n\nKami menantikan kabar baik dari Anda.\n\nHormat kami,\n${signatory}\n${exporter}`,
        }
      : {
          subject: `Follow-Up: Export Offer & Product Sample — ${product} [${ref}]`,
          body: `Dear ${buyerPic},\n\nI hope this message finds you well. We are following up on our quotation for ${product} (${qtyLabel}, ${incoterm} ${port}, total ${totalLabel}).\n\nPlease let us know if your team requires product samples, Certificate of Analysis (CoA), or any adjustment on container volume (${shipment.containerType || "40HC"}) and payment terms. We would be glad to discuss and finalize the best arrangement for your shipment.\n\nLooking forward to your feedback.\n\nBest regards,\n${signatory}\n${exporter}`,
        };
  }

  if (presetId === "pi_dp_billing") {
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

  const handlePreviewSinglePdf = (doc: BuyerAttachableDoc) => {
    try {
      const { blob, filename } = buildBuyerPdfAttachment(doc, shipment, {
        isId: lang === "id",
        markAsScannedCopy,
      });
      triggerBlobDownload(blob, filename);
      toast.success(`PDF "${filename}" diunduh untuk pratinjau.`);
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
      // 1. Generate seluruh lampiran PDF yang dipilih
      const generatedBlobs: { blob: Blob; filename: string; contentBase64: string }[] = [];
      for (const doc of selectedDocs) {
        const { blob, filename } = buildBuyerPdfAttachment(doc, shipment, {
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

  return (
    <div className="buyer-outbox-root">
      {/* 1. Sleek Single-Row Template & Language Bar */}
      <div className="buyer-outbox-topbar">
        <div className="buyer-outbox-tabs" role="tablist" aria-label="Jenis korespondensi">
          {PRESETS.map((preset, idx) => {
            const isActive = preset.id === presetId;
            return (
              <React.Fragment key={preset.id}>
                {idx === 2 && <span className="buyer-tab-sep" aria-hidden="true" />}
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

      {/* 2. Clean 2-Column Workspace */}
      <div className="buyer-outbox-grid">
        {/* LEFT COLUMN: Composer & Attachments */}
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
              title="Muat ulang teks dari data transaksi aktif"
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

            {(presetId === "pi_dp_billing" || presetId === "tt_scanned_copy") && (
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

          <label className="buyer-field">
            <span>Pesan</span>
            <textarea
              rows={9}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
            />
          </label>

          {/* Compact Attachments Box */}
          <div className="buyer-attachments-box">
            <div className="buyer-attachments-head">
              <span className="buyer-attachments-title">Lampiran PDF</span>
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

            <div className="buyer-doc-chips">
              {ALL_ATTACHABLE_DOCS.map((doc) => {
                const checked = selectedDocs.includes(doc);
                return (
                  <div key={doc} className={`buyer-doc-chip ${checked ? "selected" : ""}`}>
                    <label className="buyer-doc-chip-check">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocAttachment(doc)}
                      />
                      <span>{doc}</span>
                    </label>
                    <button
                      type="button"
                      className="buyer-doc-chip-dl"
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
        </section>

        {/* RIGHT COLUMN: Send Action + Tabbed Preview/History */}
        <div className="buyer-outbox-side">
          <section className="buyer-outbox-card buyer-send-card">
            <div className="buyer-readiness-line">
              {emailIsValid ? (
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={15} className="text-amber-600 shrink-0" />
              )}
              <span>
                {emailIsValid
                  ? `Siap kirim ke ${toEmail.trim()} · ${totalAttachmentCount} lampiran`
                  : "Isi alamat email buyer di kolom Kepada"}
              </span>
            </div>

            {!hasBankReady && (presetId === "pi_dp_billing" || presetId === "tt_scanned_copy") && (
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

            <div className="buyer-send-actions">
              <button
                type="button"
                className="buyer-send-primary-btn"
                disabled={isSending || !emailIsValid}
                onClick={handleSendEmail}
              >
                <Send size={14} />
                <span>{isSending ? "Mengirim..." : "Kirim Email"}</span>
              </button>

              <div className="buyer-send-secondary-row">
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
                          {markAsScannedCopy && doc !== "Quotation" ? `SCANNED_COPY_${doc}.pdf` : `${doc}.pdf`}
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
