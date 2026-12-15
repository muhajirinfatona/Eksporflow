import { jsPDF } from "jspdf";
import type { DocumentType, Shipment } from "@shared/shipment";
import { calculateDocumentItems, calculateDocumentTotals } from "@shared/documentEngine";
import { calculatePricing } from "@shared/pricing";
import { formatMoney, formatNumber } from "@shared/format";
import { getDocumentNumber, type ExportDocData } from "./documentExporters";
import { exportToPdf } from "./documentSetExport";
import { getDocCanvasSnapshot, renderSavedCanvasToPdfBlob } from "./docEditBridge";

export type BuyerMailPresetId =
  | "inquiry"
  | "quotation"
  | "negotiation"
  | "pre_tx_followup"
  | "pi_dp_billing"
  | "sc_review"
  | "tt_scanned_copy";

export type BuyerAttachableDoc =
  | "Introduction Letter"
  | "Quotation"
  | "Proforma Invoice"
  | "Sales Contract"
  | "Commercial Invoice"
  | "Packing List"
  | "Shipping Instruction";

export interface BuyerUploadedFile {
  id: string;
  filename: string;
  sizeBytes: number;
  contentType: string;
  contentBase64: string;
}

export interface BuyerOutboxLogItem {
  id: string;
  sentAt: string;
  presetId: BuyerMailPresetId;
  presetLabel: string;
  to: string;
  cc?: string;
  subject: string;
  attachments: string[];
  mode: "resend" | "client_fallback";
  messageId?: string;
  reference: string;
}

export function buildExportDocDataFromShipment(shipment: Shipment): ExportDocData {
  const calculatedLineItems = calculateDocumentItems(shipment);
  const docTotals = calculateDocumentTotals(calculatedLineItems, shipment.currency || "USD");
  const pricing = calculatePricing(shipment);

  const totalAmount = docTotals.totalAmount || pricing.active.offer || shipment.quantity * shipment.unitPrice;
  const fobScenario = pricing.scenarios.find((s) => s.term === "FOB");
  const bagsCount = shipment.cartonQty || shipment.quantity || 100;
  const netWeightMT = Number(((bagsCount * (shipment.cartonWeight || 10)) / 1000).toFixed(3)) || 1;
  const unitPricePerMT = netWeightMT > 0 ? totalAmount / netWeightMT : shipment.unitPrice || 0;

  return {
    exporterName: shipment.exporter || "PT Nusantara Ekspor Mandiri",
    exporterAddress: shipment.letterheadText || "Makassar, South Sulawesi, Indonesia",
    exporterPhone: shipment.exporterContact || "+62 812-3456-7890",
    exporterEmail: "official@indicoexport.com",
    buyerName: shipment.buyer || shipment.preTransactionData?.prospectCompany || "Buyer Company",
    buyerAddress: shipment.buyerAddress || shipment.destination || "",
    buyerCountry: shipment.buyerCountry || shipment.preTransactionData?.prospectCountry || "",
    buyerPicName: shipment.buyerPicName || "",
    buyerPicRole: shipment.buyerPicRole || "",
    buyerPhone: shipment.buyerPhone || "",
    buyerEmail: shipment.buyerEmail || shipment.preTransactionData?.prospectEmail || "",
    signatoryName: shipment.signatoryName || "Export Director",
    signatoryRole: shipment.signatoryRole || "Export Director",
    poNumber: shipment.poNumber || shipment.reference || "PO-001",
    bankName: shipment.bankName || "PT. Bank Mandiri (Persero) Tbk",
    bankAddress: shipment.bankAddress || "Makassar, Indonesia",
    bankAccountNo: shipment.bankAccountNo || "152-00-9876543-2",
    bankSwift: shipment.bankSwift || "BMRIIDJA",
    paymentTerms: shipment.paymentTerms || "30% Advance Payment (T/T), 70% against Scanned Copy of B/L",
    pol: "Makassar New Port, Indonesia",
    pod: shipment.destination || shipment.namedPlace || "Port of Destination",
    incoterm: shipment.incoterm || "CIF",
    currency: shipment.currency || "USD",
    productName: shipment.product || "Export Commodity",
    hsCode: shipment.hsCode || "0000.00",
    bagsCount,
    netWeightMT,
    unitPricePerMT,
    totalAmount,
    amountInWords: `${shipment.currency || "USD"} ${formatNumber(totalAmount, 2)}`,
    contractLayout: shipment.contractLayout || "1-page",
    contractSpecialTerms: shipment.contractSpecialTerms || "",
    vesselName: shipment.vesselName || "TBA",
    blNumber: shipment.blNumber || "DRAFT-BL",
    containerNo: shipment.containerNumber || "TBA",
    sealNo: shipment.sealNumber || "TBA",
    sellerSignatureImage: shipment.sellerSignatureImage,
    sellerSignatureDate: shipment.sellerSignatureDate,
    sellerVerificationCode: shipment.sellerVerificationCode || "EF-VERIFIED",
    buyerSignatureImage: shipment.buyerSignatureImage,
    buyerSignatureDate: shipment.buyerSignatureDate,
    buyerVerificationCode: shipment.buyerVerificationCode || "",
    includeOfficialStamp: shipment.includeOfficialStamp,
    paperSize: shipment.paperSize || "A4",
    documentOrientation: shipment.documentOrientation || "Portrait",
    fontFamily: shipment.docEditorFontFamily || "Calibri",
    fontSize: shipment.docEditorFontSize || 10.5,
    lineHeight: shipment.docEditorLineHeight || 1.25,
    lineItems: calculatedLineItems,
    fobAmount: fobScenario?.offer || pricing.goods,
    freightAmount: shipment.freight || 0,
    insuranceAmount: shipment.insurance || 0,
    containerType: shipment.containerType || "40HC",
    packageType: shipment.packageType || "Export Carton",
  };
}

/**
 * Menghasilkan PDF Surat Penawaran Resmi (Formal Export Quotation) yang bersih dan siap dilampirkan ke email buyer.
 */
export function exportQuotationPdf(shipment: Shipment, isId: boolean): Blob {
  const data = buildExportDocDataFromShipment(shipment);
  const pricing = calculatePricing(shipment);
  const totalOffer = pricing.active.offer > 0 ? pricing.active.offer : data.totalAmount;
  const issueDate = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const validUntil = new Date(Date.now() + 14 * 86400000).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const quoteNo = shipment.preTransactionData?.referenceNumber || `QUO-${shipment.reference || "EXP-001"}`;

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const pageW = 210;
  const margin = 16;
  const usableW = pageW - margin * 2;
  let y = 18;

  // Header Eksportir
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.setTextColor(15, 41, 66);
  pdf.text((data.exporterName || "EXPORTER").toUpperCase(), margin, y);
  y += 5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text(data.exporterAddress || "Indonesia", margin, y);
  y += 4;
  pdf.text(`Tel: ${data.exporterPhone}  |  Email: ${data.exporterEmail}`, margin, y);

  // Double rule
  y += 4;
  pdf.setDrawColor(15, 41, 66);
  pdf.setLineWidth(0.7);
  pdf.line(margin, y, pageW - margin, y);
  pdf.setLineWidth(0.25);
  pdf.line(margin, y + 1.2, pageW - margin, y + 1.2);

  // Title
  y += 10;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(15, 23, 42);
  pdf.text(isId ? "SURAT PENAWARAN HARGA EKSPOR (QUOTATION)" : "OFFICIAL EXPORT QUOTATION", margin, y);

  // Meta grid
  y += 7;
  pdf.setDrawColor(203, 213, 225);
  pdf.setFillColor(248, 250, 252);
  pdf.rect(margin, y, usableW, 24, "FD");

  const midX = margin + usableW * 0.55;
  pdf.line(midX, y, midX, y + 24);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  pdf.text(isId ? "KEPADA (BUYER / PROSPEK)" : "PREPARED FOR (BUYER)", margin + 3, y + 5);
  pdf.setFontSize(9.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(data.buyerName || "Prospective Buyer", margin + 3, y + 10.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.2);
  pdf.setTextColor(51, 65, 85);
  pdf.text(
    [data.buyerCountry, data.buyerEmail].filter(Boolean).join(" · ") || data.pod,
    margin + 3,
    y + 15.5,
  );
  if (data.buyerPicName) {
    pdf.text(`Attn: ${data.buyerPicName}`, margin + 3, y + 20.5);
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  pdf.text(isId ? "NO. PENAWARAN" : "QUOTATION NO.", midX + 3, y + 5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(quoteNo, midX + 36, y + 5);
  pdf.setTextColor(71, 85, 105);
  pdf.text(isId ? "TANGGAL" : "ISSUE DATE", midX + 3, y + 10.5);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(15, 23, 42);
  pdf.text(issueDate, midX + 36, y + 10.5);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(71, 85, 105);
  pdf.text(isId ? "BERLAKU S/D" : "VALID UNTIL", midX + 3, y + 16);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(15, 23, 42);
  pdf.text(validUntil, midX + 36, y + 16);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(71, 85, 105);
  pdf.text("INCOTERMS", midX + 3, y + 21);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(15, 23, 42);
  pdf.text(`${data.incoterm} (${data.pod})`, midX + 36, y + 21);

  // Commercial Offer Table
  y += 32;
  pdf.setFillColor(15, 41, 66);
  pdf.rect(margin, y, usableW, 8, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.setTextColor(255, 255, 255);
  pdf.text(isId ? "DESKRIPSI PRODUK & HS CODE" : "PRODUCT DESCRIPTION & HS CODE", margin + 3, y + 5.3);
  pdf.text(isId ? "KUANTITAS" : "QTY", margin + 96, y + 5.3);
  pdf.text(isId ? "HARGA SATUAN" : "UNIT PRICE", margin + 124, y + 5.3);
  pdf.text(isId ? "TOTAL NILAI" : "TOTAL OFFER", pageW - margin - 3, y + 5.3, { align: "right" });

  y += 8;
  pdf.setDrawColor(203, 213, 225);
  pdf.rect(margin, y, usableW, 20, "S");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(15, 23, 42);
  pdf.text(data.productName, margin + 3, y + 6.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  pdf.text(`HS Code: ${data.hsCode} · ${shipment.packageType || "Export Standard Packaging"}`, margin + 3, y + 11.5);
  pdf.text(`Container: ${shipment.containerType || "40HC"} · Est. Net ${formatNumber(data.netWeightMT, 2)} MT`, margin + 3, y + 16.5);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.8);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`${formatNumber(shipment.quantity)} ${shipment.unit}`, margin + 96, y + 8);
  pdf.text(formatMoney(shipment.unitPrice, data.currency), margin + 124, y + 8);
  pdf.setFont("helvetica", "bold");
  pdf.text(formatMoney(totalOffer, data.currency), pageW - margin - 3, y + 8, { align: "right" });

  // Terms & Conditions
  y += 28;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.setTextColor(15, 41, 66);
  pdf.text(isId ? "KETENTUAN PENAWARAN & PEMBAYARAN" : "COMMERCIAL TERMS & CONDITIONS", margin, y);
  y += 5.5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 41, 59);
  const terms = [
    `${isId ? "1. Skema Harga" : "1. Price Basis"}: ${data.incoterm} ${data.pod} (ICC Incoterms 2020) — ${formatMoney(totalOffer, data.currency)}`,
    `${isId ? "2. Syarat Pembayaran" : "2. Payment Terms"}: ${data.paymentTerms}`,
    `${isId ? "3. Waktu Pengapalan" : "3. Lead Time"}: ${isId ? "14–21 hari kerja setelah penerimaan PO & Uang Muka (DP)" : "14–21 working days upon receipt of PO and Down Payment"}`,
    `${isId ? "4. Dokumen Ekspor" : "4. Export Documents"}: Proforma Invoice, Commercial Invoice, Packing List, Bill of Lading, Certificate of Origin`,
    `${isId ? "5. Catatan Salinan Digital" : "5. Electronic Quotation"}: ${isId ? "Penawaran ini berlaku selama 14 hari kalender sejak tanggal terbit." : "This quotation remains valid for 14 calendar days from the issue date."}`,
  ];
  for (const line of terms) {
    const wrapped = pdf.splitTextToSize(line, usableW);
    pdf.text(wrapped, margin, y);
    y += wrapped.length * 4.6 + 1;
  }

  // Bank info box
  y += 6;
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.rect(margin, y, usableW, 20, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.setTextColor(15, 41, 66);
  pdf.text(isId ? "REKENING BANK EKSPORTIR (UNTUK PEMBAYARAN DP / T/T)" : "EXPORTER REMITTANCE BANK ACCOUNT", margin + 3, y + 5.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.2);
  pdf.setTextColor(30, 41, 59);
  pdf.text(`Bank: ${data.bankName}  |  SWIFT: ${data.bankSwift}`, margin + 3, y + 11);
  pdf.text(`Beneficiary: ${data.exporterName}  |  Account No.: ${data.bankAccountNo}`, margin + 3, y + 16);

  // Signatory
  y += 32;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text(isId ? "Hormat kami," : "Sincerely,", margin, y);
  y += 14;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(data.signatoryName || "Export Director", margin, y);
  y += 4.5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.2);
  pdf.setTextColor(71, 85, 105);
  pdf.text(`${data.signatoryRole || "Export Director"} · ${data.exporterName}`, margin, y);

  // Footer
  pdf.setFontSize(7.2);
  pdf.setTextColor(100, 116, 139);
  pdf.text("ELECTRONIC QUOTATION · NON-NEGOTIABLE DIGITAL COPY", margin, 290);
  pdf.text("PAGE 1/1", pageW - margin, 290, { align: "right" });

  return pdf.output("blob");
}

/**
 * Menghasilkan Blob PDF + nama file resmi untuk salah satu dokumen lampiran email buyer.
 * Apabila dokumen telah diedit di Mode Edit atau dikunci sebagai Snapshot pada menu Dokumen Ekspor,
 * PDF dihasilkan langsung dari kanvas tersebut agar isi dan tata letaknya persis sama.
 */
export async function buildBuyerPdfAttachment(
  docType: BuyerAttachableDoc,
  shipment: Shipment,
  options: { isId: boolean; markAsScannedCopy: boolean },
): Promise<{ blob: Blob; filename: string; source: "editor_canvas" | "vector_template" }> {
  const safeRef = (shipment.reference || "EXP").replace(/[^a-zA-Z0-9-_]/g, "_");
  const prefix =
    options.markAsScannedCopy && docType !== "Quotation" && docType !== "Introduction Letter"
      ? "SCANNED_COPY_"
      : "";
  const docNo = getDocumentNumber(docType as DocumentType, options.isId).replace(/[^a-zA-Z0-9-_]/g, "_");
  const slug = docType.replace(/\s+/g, "_");
  const filename =
    docType === "Introduction Letter"
      ? `Surat_Perkenalan_${safeRef}.pdf`
      : docType === "Quotation"
        ? `Quotation_${safeRef}.pdf`
        : `${prefix}${slug}_${docNo}.pdf`;

  // 1. Cek apakah ada hasil edit Mode Edit / Snapshot dari menu Dokumen Ekspor
  const savedCanvas = getDocCanvasSnapshot(shipment.reference, docType as DocumentType);
  if (savedCanvas) {
    const canvasBlob = await renderSavedCanvasToPdfBlob(savedCanvas, {
      markAsScannedCopy:
        options.markAsScannedCopy && docType !== "Quotation" && docType !== "Introduction Letter",
    });
    if (canvasBlob) {
      return { blob: canvasBlob, filename, source: "editor_canvas" };
    }
  }

  // 2. Fallback ke generator PDF vektor resmi yang sama dengan menu Dokumen Ekspor
  if (docType === "Quotation") {
    const data = buildExportDocDataFromShipment(shipment);
    const blob = exportToPdf("Quotation", data, options.isId);
    return {
      blob,
      filename,
      source: "vector_template",
    };
  }

  const data = buildExportDocDataFromShipment(shipment);
  const blob = exportToPdf(docType as DocumentType, data, options.isId);
  return {
    blob,
    filename,
    source: "vector_template",
  };
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Gagal membaca file lampiran."));
    reader.readAsDataURL(blob);
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
