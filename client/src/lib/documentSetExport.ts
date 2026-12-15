import { jsPDF } from "jspdf";
import JSZip from "jszip";
import { type DocumentType, getPaperSizeSpec } from "@shared/shipment";
import { formatMoney, formatNumber } from "@shared/format";
import {
  exportToDocx,
  getDocumentNumber,
  type ExportDocData,
} from "./documentExporters";

const NAVY: [number, number, number] = [15, 41, 66]; // #0f2942
const BORDER_SLATE: [number, number, number] = [100, 116, 139]; // #64748b
const TEXT_DARK: [number, number, number] = [15, 23, 42]; // #0f172a
const TEXT_BODY: [number, number, number] = [30, 41, 59]; // #1e293b
const TEXT_MUTED: [number, number, number] = [71, 85, 105]; // #475569
const SHADE_LIGHT: [number, number, number] = [248, 250, 252]; // #f8fafc
const LINE_W = 0.42; // Crisp ~1.2pt border, never clipped

function sanitizeFilenameSegment(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "-")
    .replace(/\s+/g, "_")
    .replace(/-+/g, "-")
    .replace(/_+/g, "_")
    .replace(/^[-_]+|[-_]+$/g, "");
}

function getFormattedIssueDate(): string {
  const now = new Date();
  return now.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getFormattedDueDate(daysAhead = 14): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function createPdfDoc(data: ExportDocData): {
  pdf: jsPDF;
  pageW: number;
  pageH: number;
  margin: number;
  usableW: number;
} {
  const paperSpec = getPaperSizeSpec(data.paperSize || "A4");
  const isLandscape = data.documentOrientation === "Landscape";
  const pageW = isLandscape ? paperSpec.heightMm : paperSpec.widthMm;
  const pageH = isLandscape ? paperSpec.widthMm : paperSpec.heightMm;
  const pdf = new jsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: [pageW, pageH],
    compress: true,
  });
  const margin = 10;
  return {
    pdf,
    pageW,
    pageH,
    margin,
    usableW: pageW - margin * 2,
  };
}

function drawFooterBar(pdf: jsPDF, pageW: number, pageH: number, margin: number, isId: boolean) {
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(...TEXT_MUTED);
    const leftText = isId
      ? "DOKUMEN KOMERSIAL INTERNASIONAL RESMI & MENGIKAT SECARA HUKUM"
      : "CONFIDENTIAL & LEGALLY BINDING INTERNATIONAL COMMERCIAL DOCUMENT";
    pdf.text(leftText, margin, pageH - 5.2);
    pdf.text(`${isId ? "HAL." : "PAGE"} ${p}/${totalPages}`, pageW - margin, pageH - 5.2, {
      align: "right",
    });
  }
}

function fitTextSingleLine(
  pdf: jsPDF,
  text: string,
  maxWidth: number,
  initialFontSize: number,
  minFontSize = 6.2
): number {
  let size = initialFontSize;
  pdf.setFontSize(size);
  while (pdf.getTextWidth(text) > maxWidth && size > minFontSize) {
    size = Math.max(minFontSize, Number((size - 0.35).toFixed(2)));
    pdf.setFontSize(size);
  }
  return size;
}

interface CellLine {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: [number, number, number];
  size?: number;
}

function measureCellBlock(
  pdf: jsPDF,
  label: string,
  lines: CellLine[],
  width: number,
  padX = 2.2,
  padY = 1.8
): number {
  const innerW = Math.max(8, width - padX * 2);
  let h = padY * 2;
  if (label) {
    h += 3.3;
  }
  for (const line of lines) {
    const size = line.size ?? 8.2;
    pdf.setFont("helvetica", line.bold ? "bold" : line.italic ? "italic" : "normal");
    pdf.setFontSize(size);
    const wrapped = pdf.splitTextToSize(line.text || "-", innerW) as string[];
    const lineStep = size * 0.42;
    h += Math.max(1, wrapped.length) * lineStep + 0.5;
  }
  return h;
}

function drawCellBlock(
  pdf: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  lines: CellLine[],
  padX = 2.2,
  padY = 1.8
) {
  const innerW = Math.max(8, w - padX * 2);
  let curY = y + padY;
  if (label) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.8);
    pdf.setTextColor(...TEXT_MUTED);
    pdf.text(label, x + padX, curY + 2.2);
    curY += 3.4;
  }
  for (const line of lines) {
    const size = line.size ?? 8.2;
    const style = line.bold && line.italic ? "bolditalic" : line.bold ? "bold" : line.italic ? "italic" : "normal";
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...(line.color ?? TEXT_DARK));
    const wrapped = pdf.splitTextToSize(line.text || "-", innerW) as string[];
    const lineStep = size * 0.42;
    for (const seg of wrapped) {
      if (curY + lineStep <= y + h - 0.6) {
        pdf.text(seg, x + padX, curY + size * 0.31);
      }
      curY += lineStep;
    }
    curY += 0.45;
  }
}

function strokeRectCrisp(pdf: jsPDF, x: number, y: number, w: number, h: number) {
  pdf.setDrawColor(...BORDER_SLATE);
  pdf.setLineWidth(LINE_W);
  pdf.rect(x, y, w, h, "S");
}

function strokeLineCrisp(pdf: jsPDF, x1: number, y1: number, x2: number, y2: number) {
  pdf.setDrawColor(...BORDER_SLATE);
  pdf.setLineWidth(LINE_W);
  pdf.line(x1, y1, x2, y2);
}

function renderUnlkTradePdf(docType: DocumentType, data: ExportDocData, isId: boolean): Blob {
  const { pdf, pageW, pageH, margin, usableW } = createPdfDoc(data);
  const docNo = getDocumentNumber(docType, isId);
  const issueDate = data.issueDate || getFormattedIssueDate();
  const dueDate = data.dueDate || getFormattedDueDate(14);
  const midX = margin + usableW / 2;
  const halfW = usableW / 2;
  const qW = halfW / 2;

  const netWeightMT = Number(data.netWeightMT || 0);
  const netWeightKg = netWeightMT * 1000;
  const grossWeightKg =
    data.lineItems && data.lineItems.length > 0
      ? data.lineItems.reduce((sum, it) => sum + (it.grossWeightKg || 0), 0)
      : Math.round(netWeightKg * 1.0125);
  const totalVolumeCbm =
    data.lineItems && data.lineItems.length > 0
      ? data.lineItems.reduce((sum, it) => sum + (it.volumeCbm || 0), 0)
      : 28.5;
  const totalPackages =
    data.lineItems && data.lineItems.length > 0
      ? data.lineItems.reduce((sum, it) => sum + (it.quantity || 0), 0)
      : data.bagsCount;

  const isPackingList = docType === "Packing List";
  const isShippingInst = docType === "Shipping Instruction";
  const isCommercialInv = docType === "Commercial Invoice";
  const isQuotation = docType === "Quotation";

  let y = margin;

  // Title Banner (Dark Navy #0f2942)
  const bannerH = 9;
  pdf.setFillColor(...NAVY);
  pdf.rect(margin, y, usableW, bannerH, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(255, 255, 255);
  const bannerTitle = isQuotation
    ? isId
      ? "SURAT PENAWARAN HARGA EKSPOR (QUOTATION)"
      : "OFFICIAL EXPORT QUOTATION"
    : docType.toUpperCase();
  pdf.text(bannerTitle, margin + usableW / 2, y + 6, { align: "center" });
  y += bannerH;

  const gridTopY = y;

  // ROW 1: Seller (Left 50%) | Doc No + Issue Date / Buyer Ref + Validity (Right 50%)
  const sellerLines: CellLine[] = [
    { text: data.exporterName, bold: true, size: 8.8 },
    { text: data.exporterAddress, size: 7.8, color: TEXT_BODY },
    {
      text: `Tel: ${data.exporterPhone || "+62 812-3456-7890"} | Email: ${data.exporterEmail || "official@indicoexport.com"}`,
      size: 7.6,
      color: TEXT_BODY,
    },
    {
      text: `${isId ? "Kontak" : "Contact Person"}: ${data.signatoryName || "Export Director"} (${data.signatoryRole || "Export Director"})`,
      size: 7.6,
      color: TEXT_BODY,
    },
  ];
  const r1LeftH = measureCellBlock(pdf, isId ? "Penjual / Eksportir" : "Seller", sellerLines, halfW);
  const r1RightTopH = Math.max(
    measureCellBlock(pdf, isId ? "Nomor Dokumen" : isCommercialInv ? "Invoice Number" : "Document Number", [{ text: docNo, bold: true, size: 8.3 }], qW),
    measureCellBlock(pdf, isId ? "Tanggal Terbit" : "Issue Date", [{ text: issueDate, bold: true, size: 8.3 }], qW)
  );
  const r1RightBotH = Math.max(
    measureCellBlock(pdf, isId ? "Referensi PO Pembeli" : "Buyer Reference", [{ text: data.poNumber || "PO-EXP-2026-001", bold: true, size: 8.3 }], qW),
    measureCellBlock(
      pdf,
      isShippingInst ? (isId ? "Nomor B/L" : "B/L Reference") : isId ? "Masa Berlaku" : "Validity / Due Date",
      [{ text: isShippingInst ? data.blNumber || "KMTC-MKS0091827" : `${dueDate} (14 Days)`, bold: true, size: 8.3 }],
      qW
    )
  );
  const row1H = Math.max(r1LeftH, r1RightTopH + r1RightBotH, 23);
  const r1SplitY = y + row1H / 2;

  drawCellBlock(pdf, margin, y, halfW, row1H, isId ? "Penjual / Eksportir" : "Seller", sellerLines);
  drawCellBlock(
    pdf,
    midX,
    y,
    qW,
    row1H / 2,
    isId
      ? isQuotation
        ? "Nomor Penawaran"
        : "Nomor Dokumen"
      : isQuotation
        ? "Quotation Number"
        : docType === "Proforma Invoice" || isCommercialInv
          ? "Invoice Number"
          : "Document Number",
    [{ text: docNo, bold: true, size: 8.3 }]
  );
  drawCellBlock(pdf, midX + qW, y, qW, row1H / 2, isId ? "Tanggal Terbit" : "Issue Date", [{ text: issueDate, bold: true, size: 8.3 }]);
  drawCellBlock(pdf, midX, r1SplitY, qW, row1H / 2, isId ? "Referensi Pembeli" : "Buyer Reference", [{ text: data.poNumber || "PO-EXP-2026-001", bold: true, size: 8.3 }]);
  drawCellBlock(
    pdf,
    midX + qW,
    r1SplitY,
    qW,
    row1H / 2,
    isShippingInst ? (isId ? "Nomor B/L" : "B/L Reference") : isId ? "Berlaku Hingga" : "Validity / Due Date",
    [{ text: isShippingInst ? data.blNumber || "KMTC-MKS0091827" : `${dueDate} (14 Days)`, bold: true, size: 8.3 }]
  );

  strokeLineCrisp(pdf, midX, y, midX, y + row1H);
  strokeLineCrisp(pdf, midX + qW, y, midX + qW, y + row1H);
  strokeLineCrisp(pdf, midX, r1SplitY, margin + usableW, r1SplitY);
  strokeLineCrisp(pdf, margin, y + row1H, margin + usableW, y + row1H);
  y += row1H;

  // ROW 2: Buyer / Consignee (Left 50%) | Method of Dispatch + Type of Shipment / Delivery (Right 50%)
  const buyerLines: CellLine[] = [
    { text: data.buyerName, bold: true, size: 8.8 },
    { text: `${data.buyerAddress}${data.buyerCountry ? `, ${data.buyerCountry}` : ""}`, size: 7.8, color: TEXT_BODY },
    {
      text: `Tel: ${data.buyerPhone || "+971 4 223 4567"} | Email: ${data.buyerEmail || "procurement@buyer.com"}`,
      size: 7.6,
      color: TEXT_BODY,
    },
    {
      text: `Attn: ${data.buyerPicName || "Procurement Director"}${data.buyerPicRole ? ` (${data.buyerPicRole})` : ""}`,
      size: 7.6,
      color: TEXT_BODY,
    },
  ];
  const r2LeftH = measureCellBlock(pdf, isId ? "Pembeli / Penerima Barang" : "Buyer / Consignee", buyerLines, halfW);
  const r2RightTopH = Math.max(
    measureCellBlock(pdf, isId ? "Metode Pengiriman" : "Method of Dispatch", [{ text: "Sea Freight (Ocean FCL)", bold: true, size: 8.3 }], qW),
    measureCellBlock(pdf, isId ? "Jenis Muatan" : "Type of Shipment", [{ text: "1 x 20' FCL Food-Grade", bold: true, size: 8.3 }], qW)
  );
  const deliveryVal =
    isShippingInst || isPackingList
      ? `${data.vesselName || "KMTC SHIMIZU V.2611N"} | Container: ${data.containerNo || "TGHU 2468135"} / Seal: ${data.sealNo || "IDMKS998877"}`
      : isId
        ? "Dalam 21 hari setelah penerimaan uang muka (DP)"
        : "Within 21 days after receipt of Advance Payment";
  const r2RightBotH = measureCellBlock(
    pdf,
    isShippingInst || isPackingList
      ? isId ? "Kapal & Nomor Kontainer" : "Vessel & Container / Seal No."
      : isId ? "Estimasi Pengapalan & Pengiriman" : "Estimated Shipment & Delivery",
    [{ text: deliveryVal, bold: true, size: 7.8 }],
    halfW
  );
  const row2H = Math.max(r2LeftH, r2RightTopH + r2RightBotH, 24);
  const r2TopActualH = Math.max(r2RightTopH, Math.min(row2H - r2RightBotH, row2H / 2));
  const r2BotActualH = row2H - r2TopActualH;
  const r2SplitY = y + r2TopActualH;

  drawCellBlock(pdf, margin, y, halfW, row2H, isId ? "Pembeli / Penerima Barang" : "Buyer / Consignee", buyerLines);
  drawCellBlock(pdf, midX, y, qW, r2TopActualH, isId ? "Metode Pengiriman" : "Method of Dispatch", [{ text: "Sea Freight (Ocean FCL)", bold: true, size: 8.3 }]);
  drawCellBlock(pdf, midX + qW, y, qW, r2TopActualH, isId ? "Jenis Muatan" : "Type of Shipment", [{ text: "1 x 20' FCL Food-Grade", bold: true, size: 8.3 }]);
  drawCellBlock(
    pdf,
    midX,
    r2SplitY,
    halfW,
    r2BotActualH,
    isShippingInst || isPackingList
      ? isId ? "Kapal & Nomor Kontainer" : "Vessel & Container / Seal No."
      : isId ? "Estimasi Pengapalan & Pengiriman" : "Estimated Shipment & Delivery",
    [{ text: deliveryVal, bold: true, size: 7.8 }]
  );

  strokeLineCrisp(pdf, midX, y, midX, y + row2H);
  strokeLineCrisp(pdf, midX + qW, y, midX + qW, r2SplitY);
  strokeLineCrisp(pdf, midX, r2SplitY, margin + usableW, r2SplitY);
  strokeLineCrisp(pdf, margin, y + row2H, margin + usableW, y + row2H);
  y += row2H;

  // ROW 3: POL / POD + Insurance / Incoterm (Left 50%) | Origin / Destination + Payment Terms (Right 50%)
  const r3TopH = Math.max(
    measureCellBlock(pdf, isId ? "Pelabuhan Muat (POL)" : "Port of Loading (POL)", [{ text: data.pol, bold: true, size: 8.2 }], qW),
    measureCellBlock(pdf, isId ? "Pelabuhan Bongkar (POD)" : "Port of Discharge (POD)", [{ text: data.pod, bold: true, size: 8.2 }], qW),
    measureCellBlock(pdf, isId ? "Negara Asal Barang" : "Country of Origin of Goods", [{ text: "Indonesia", bold: true, size: 8.2 }], qW),
    measureCellBlock(pdf, isId ? "Negara Tujuan Akhir" : "Country of Final Destination", [{ text: data.buyerCountry || "United Arab Emirates", bold: true, size: 8.2 }], qW),
    10.5
  );
  const insuranceText =
    data.incoterm === "CIF"
      ? isId ? "Ditanggung Penjual (110%)" : "Covered by Seller (110%)"
      : isId ? "Ditanggung Pembeli (FOB)" : "Buyer Coverage (FOB)";
  const paymentText =
    data.paymentTerms ||
    (isId
      ? "Telegraphic Transfer (T/T) - 30% DP / 70% terhadap Salinan B/L"
      : "Telegraphic Transfer (T/T) - 30% DP / 70% against Copy of B/L");
  const r3BotH = Math.max(
    measureCellBlock(pdf, isId ? "Asuransi Pengapalan" : "Marine Insurance", [{ text: insuranceText, bold: true, size: 8.2 }], qW),
    measureCellBlock(pdf, isId ? "Incoterm Perdagangan" : "Trade Incoterm", [{ text: `${data.incoterm} Makassar (2020)`, bold: true, size: 8.2 }], qW),
    measureCellBlock(pdf, isId ? "Syarat / Metode Pembayaran" : "Terms / Method of Payment", [{ text: paymentText, bold: true, size: 8.2 }], halfW),
    10.5
  );
  const row3H = r3TopH + r3BotH;
  const r3SplitY = y + r3TopH;

  drawCellBlock(pdf, margin, y, qW, r3TopH, isId ? "Pelabuhan Muat (POL)" : "Port of Loading (POL)", [{ text: data.pol, bold: true, size: 8.2 }]);
  drawCellBlock(pdf, margin + qW, y, qW, r3TopH, isId ? "Pelabuhan Bongkar (POD)" : "Port of Discharge (POD)", [{ text: data.pod, bold: true, size: 8.2 }]);
  drawCellBlock(pdf, midX, y, qW, r3TopH, isId ? "Negara Asal Barang" : "Country of Origin of Goods", [{ text: "Indonesia", bold: true, size: 8.2 }]);
  drawCellBlock(pdf, midX + qW, y, qW, r3TopH, isId ? "Negara Tujuan Akhir" : "Country of Final Destination", [{ text: data.buyerCountry || "United Arab Emirates", bold: true, size: 8.2 }]);

  drawCellBlock(pdf, margin, r3SplitY, qW, r3BotH, isId ? "Asuransi Pengapalan" : "Marine Insurance", [{ text: insuranceText, bold: true, size: 8.2 }]);
  drawCellBlock(pdf, margin + qW, r3SplitY, qW, r3BotH, isId ? "Incoterm Perdagangan" : "Trade Incoterm", [{ text: `${data.incoterm} Makassar (2020)`, bold: true, size: 8.2 }]);
  drawCellBlock(pdf, midX, r3SplitY, halfW, r3BotH, isId ? "Syarat / Metode Pembayaran" : "Terms / Method of Payment", [{ text: paymentText, bold: true, size: 8.2 }]);

  strokeLineCrisp(pdf, margin + qW, y, margin + qW, y + row3H);
  strokeLineCrisp(pdf, midX, y, midX, y + row3H);
  strokeLineCrisp(pdf, midX + qW, y, midX + qW, r3SplitY);
  strokeLineCrisp(pdf, margin, r3SplitY, margin + usableW, r3SplitY);
  strokeLineCrisp(pdf, margin, y + row3H, margin + usableW, y + row3H);
  y += row3H;

  // ROW 4: LINE ITEMS TABLE — Exact 50% | 50% alignment!
  // Proforma & Commercial Invoice use the user's locked proportions: 9.5% / 40.5% | 11.5% / 10.5% / 10.5% / 17.5%
  interface ColDef {
    label: string;
    pct: number;
    align: "left" | "center" | "right";
  }
  const cols: ColDef[] = isPackingList
    ? [
        { label: "No", pct: 5, align: "center" },
        { label: isId ? "Kode HS" : "HS Code", pct: 9.5, align: "center" },
        { label: isId ? "Deskripsi Barang & Kemasan" : "Description of Goods & Packing", pct: 35.5, align: "left" },
        { label: isId ? "Kemasan" : "Packages", pct: 12.5, align: "right" },
        { label: isId ? "Berat Neto" : "Net Weight", pct: 12.5, align: "right" },
        { label: isId ? "Berat Bruto" : "Gross Weight", pct: 12.5, align: "right" },
        { label: isId ? "Volume" : "Volume (CBM)", pct: 12.5, align: "right" },
      ]
    : isShippingInst
      ? [
          { label: "No", pct: 5, align: "center" },
          { label: isId ? "Kode HS" : "HS Code", pct: 9.5, align: "center" },
          { label: isId ? "Deskripsi Kargo & Marka" : "Cargo Description & Marks", pct: 35.5, align: "left" },
          { label: isId ? "Kemasan" : "Packages", pct: 16.7, align: "right" },
          { label: isId ? "Berat Bruto" : "Gross Weight", pct: 16.7, align: "right" },
          { label: isId ? "Kubikasi" : "Measurement", pct: 16.6, align: "right" },
        ]
      : [
          { label: "No", pct: 5, align: "center" },
          { label: isId ? "Kode HS" : "HS Code", pct: 9.5, align: "center" },
          { label: isId ? "Deskripsi Barang" : "Description of Goods", pct: 35.5, align: "left" },
          { label: isId ? "Kuantitas" : "Unit Quantity", pct: 11.5, align: "right" },
          { label: isId ? "Satuan" : "Unit Type", pct: 10.5, align: "center" },
          { label: isId ? "Harga Satuan" : "Unit Price", pct: 10.5, align: "right" },
          { label: isId ? "Total Harga" : "Amount", pct: 17.5, align: "right" },
        ];

  const colXs: number[] = [];
  const colWs: number[] = [];
  let accX = margin;
  for (let i = 0; i < cols.length; i++) {
    const w = i === cols.length - 1 ? margin + usableW - accX : (usableW * cols[i].pct) / 100;
    colXs.push(accX);
    colWs.push(w);
    accX += w;
  }

  // Table Header Row (fill FIRST, stroke AFTER so lines are 100% crisp!)
  const thH = 8.5;
  pdf.setFillColor(...SHADE_LIGHT);
  pdf.rect(margin, y, usableW, thH, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.8);
  pdf.setTextColor(...TEXT_DARK);
  for (let i = 0; i < cols.length; i++) {
    const wrapped = pdf.splitTextToSize(cols[i].label, colWs[i] - 2.4) as string[];
    const cx = colXs[i] + colWs[i] / 2;
    const startY = wrapped.length > 1 ? y + 3.5 : y + 5.3;
    wrapped.forEach((ln, idx) => {
      pdf.text(ln, cx, startY + idx * 3.1, { align: "center" });
    });
  }
  strokeLineCrisp(pdf, margin, y, margin + usableW, y);
  for (let i = 1; i < cols.length; i++) {
    strokeLineCrisp(pdf, colXs[i], y, colXs[i], y + thH);
  }
  strokeLineCrisp(pdf, margin, y + thH, margin + usableW, y + thH);
  y += thH;

  // Table Body Item Row(s)
  const descLines: CellLine[] = [
    { text: data.productName, bold: true, size: 8.8, color: TEXT_DARK },
    {
      text: isId
        ? "• Spesifikasi: Mutu Ekspor Grade A, Kadar Air <= 2.5%, Mesh 16-18, Kemurnian 99%"
        : "• Specification: Grade A Export Quality, Moisture Max 2.5%, Mesh 16-18, Purity 99%",
      size: 7.9,
      color: TEXT_BODY,
    },
    {
      text: isId
        ? `• Kemasan: Karung Kertas Kraft Multiwall 20 kg neto dengan Lapisan PE Food-Grade (${formatNumber(data.bagsCount)} Karung)`
        : `• Packing: 20 kg net / Multiwall Kraft Paper Bag with Food-Grade PE Inner Liner (${formatNumber(data.bagsCount)} Bags)`,
      size: 7.9,
      color: TEXT_BODY,
    },
    {
      text: isId
        ? `• Berat Neto: ${formatNumber(netWeightKg, 2)} Kgs | Berat Bruto: ${formatNumber(grossWeightKg, 2)} Kgs | Muatan: 1 x 20' FCL`
        : `• Net Weight: ${formatNumber(netWeightKg, 2)} Kgs | Gross Weight: ${formatNumber(grossWeightKg, 2)} Kgs | Load: 1 x 20' FCL`,
      size: 7.9,
      color: TEXT_BODY,
    },
  ];
  // Pre-measure Row 5 height so Line Items body stretches cleanly to fill the A4 sheet (no awkward bottom void)
  const amountWordsLines: CellLine[] = isShippingInst
    ? [
        {
          text: isId
            ? "1. Terbitkan Set Lengkap (3/3) Asli Clean on Board Ocean B/L + 3 Salinan Non-Negotiable."
            : "1. Issue Full Set (3/3) Original Clean on Board Ocean B/L + 3 Non-Negotiable Copies.",
          size: 7.5,
          color: TEXT_BODY,
        },
        {
          text: isId
            ? `2. Ketentuan Freight: ${data.incoterm === "FOB" ? "FREIGHT COLLECT" : "FREIGHT PREPAID"} (${data.incoterm} Makassar, Incoterms 2020).`
            : `2. Freight Term: ${data.incoterm === "FOB" ? "FREIGHT COLLECT" : "FREIGHT PREPAID"} (${data.incoterm} Makassar, Incoterms 2020).`,
          size: 7.5,
          color: TEXT_BODY,
        },
        {
          text: isId
            ? "3. Kontainer: Bersih, Kering, Tidak Berbau, Standar Food-Grade 20ft GP Container."
            : "3. Container: Clean, Dry, Odorless, Food-Grade 20ft GP Container.",
          size: 7.5,
          color: TEXT_BODY,
        },
        {
          text: isId
            ? "4. Kirim Draf B/L & Draf PEB untuk verifikasi sebelum penerbitan final."
            : "4. Send Draft B/L & Draft PEB for verification prior to final issuance.",
          size: 7.5,
          color: TEXT_BODY,
        },
      ]
    : [
        { text: `Say: ${data.amountInWords}`, italic: true, size: 7.7, color: TEXT_DARK },
        {
          text: isId
            ? `Total Muatan: ${formatNumber(data.bagsCount)} Karung Kertas Kraft Multiwall @ 20 kg Neto dalam Kontainer 1 x 20' FCL Food-Grade.`
            : `Total Volume: ${formatNumber(data.bagsCount)} Multiwall Kraft Paper Bags @ 20 kg Net loaded in 1 x 20' FCL Food-Grade Container.`,
          size: 7.4,
          color: TEXT_BODY,
        },
        ...(isCommercialInv
          ? [
              {
                text: isId
                  ? "Pernyataan: Dengan ini kami menyatakan bahwa faktur ini menunjukkan harga sebenarnya dari barang yang diuraikan dan seluruh keterangan adalah benar serta tepat."
                  : "Declaration: We hereby certify that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
                size: 7.3,
                color: TEXT_MUTED,
              },
            ]
          : []),
      ];

  const bankLines: CellLine[] = [
    { text: `${isId ? "Nama Bank" : "Bank Name"}: ${data.bankName || "PT. Bank Mandiri (Persero) Tbk"}`, size: 7.5, color: TEXT_BODY },
    {
      text: `${isId ? "Alamat Bank" : "Bank Address"}: ${data.bankAddress || "Jl. Boulevard, Panakkukang, Makassar, South Sulawesi, Indonesia"}`,
      size: 7.5,
      color: TEXT_BODY,
    },
    { text: `${isId ? "Nama Rekening" : "Account Name"}: ${data.exporterName}`, size: 7.5, color: TEXT_BODY },
    {
      text: `${isId ? "Nomor Rekening" : "Account Number"}: ${data.bankAccountNo || "152-00-9876543-2"} (${data.currency} Account)`,
      size: 7.5,
      color: TEXT_BODY,
    },
    {
      text: `${isId ? "Kode SWIFT" : "SWIFT Code"}: ${data.bankSwift || "BMRIIDJA"} | ${isId ? "Mata Uang" : "Currency"}: ${data.currency}`,
      size: 7.5,
      color: TEXT_BODY,
    },
  ];

  const leftTopH = measureCellBlock(
    pdf,
    isShippingInst
      ? isId ? "Instruksi Khusus Dokumen & Penanganan" : "Special Documentary & Handling Instructions"
      : "Amount in Words",
    amountWordsLines,
    halfW
  );
  const leftBotH = isShippingInst
    ? 0
    : measureCellBlock(
        pdf,
        isId ? "Rincian Bank Penerima (Beneficiary Bank)" : "Beneficiary Bank Details",
        bankLines,
        halfW
      );

  const totalBarH = 8.5;
  const placeDateH = 10.5;
  const sigCompH = 10;
  const sigBoxMinH = 28;
  const rightMinH = totalBarH + placeDateH + sigCompH + sigBoxMinH;
  const row5H = Math.max(leftTopH + leftBotH, rightMinH);

  const f1HVal = !isPackingList && !isShippingInst ? 7 : 0;
  const f2HVal = 7.4;
  const bottomFooterReserve = 11.5;
  const minItemBodyH = Math.max(measureCellBlock(pdf, "", descLines, colWs[2], 2.4, 2.4), 34);
  const availableItemBodyH = pageH - bottomFooterReserve - y - f1HVal - f2HVal - row5H;
  const itemBodyH = Math.max(minItemBodyH, availableItemBodyH);

  // Draw cell contents
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.2);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text("1", colXs[0] + colWs[0] / 2, y + 5.5, { align: "center" });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(data.hsCode || "-", colXs[1] + colWs[1] / 2, y + 5.5, { align: "center" });

  drawCellBlock(pdf, colXs[2], y, colWs[2], itemBodyH, "", descLines, 2.4, 2.2);

  const rightVals: { text: string; bold?: boolean }[] = isPackingList
    ? [
        { text: `${formatNumber(totalPackages)} Bags`, bold: true },
        { text: `${formatNumber(netWeightKg, 2)} Kg` },
        { text: `${formatNumber(grossWeightKg, 2)} Kg`, bold: true },
        { text: `${formatNumber(totalVolumeCbm, 2)} CBM`, bold: true },
      ]
    : isShippingInst
      ? [
          { text: `${formatNumber(totalPackages)} Bags`, bold: true },
          { text: `${formatNumber(grossWeightKg, 2)} Kgs`, bold: true },
          { text: `${formatNumber(totalVolumeCbm, 3)} CBM`, bold: true },
        ]
      : [
          { text: formatNumber(netWeightMT, 2), bold: true },
          { text: "MT" },
          { text: formatMoney(data.unitPricePerMT, data.currency) },
          { text: formatMoney(data.totalAmount, data.currency), bold: true },
        ];

  for (let idx = 0; idx < rightVals.length; idx++) {
    const colIdx = idx + 3;
    const cellVal = rightVals[idx];
    pdf.setFont("helvetica", cellVal.bold ? "bold" : "normal");
    pdf.setTextColor(...TEXT_DARK);
    fitTextSingleLine(pdf, cellVal.text, colWs[colIdx] - 3.2, 8.2, 6.2);
    const align = cols[colIdx].align;
    const tx =
      align === "right"
        ? colXs[colIdx] + colWs[colIdx] - 1.8
        : align === "center"
          ? colXs[colIdx] + colWs[colIdx] / 2
          : colXs[colIdx] + 1.8;
    pdf.text(cellVal.text, tx, y + 5.5, { align });
  }

  for (let i = 1; i < cols.length; i++) {
    strokeLineCrisp(pdf, colXs[i], y, colXs[i], y + itemBodyH);
  }
  strokeLineCrisp(pdf, margin, y + itemBodyH, margin + usableW, y + itemBodyH);
  y += itemBodyH;

  // Table Footer Row 1: Total This Page (Invoice docs)
  if (!isPackingList && !isShippingInst) {
    const f1H = 7;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(...TEXT_BODY);
    pdf.text(isId ? "Total Halaman Ini" : "Total This Page", margin + halfW / 2, y + 4.7, { align: "center" });

    const f1Vals = [
      { text: formatNumber(netWeightMT, 2), bold: true },
      { text: "MT", bold: false },
      { text: "-", bold: false },
      { text: formatMoney(data.totalAmount, data.currency), bold: true },
    ];
    f1Vals.forEach((v, idx) => {
      const ci = idx + 3;
      pdf.setFont("helvetica", v.bold ? "bold" : "normal");
      pdf.setTextColor(...TEXT_DARK);
      fitTextSingleLine(pdf, v.text, colWs[ci] - 3.2, 8, 6.2);
      const align = cols[ci].align;
      const tx = align === "right" ? colXs[ci] + colWs[ci] - 1.8 : colXs[ci] + colWs[ci] / 2;
      pdf.text(v.text, tx, y + 4.7, { align });
    });

    for (let i = 3; i < cols.length; i++) {
      strokeLineCrisp(pdf, colXs[i], y, colXs[i], y + f1H);
    }
    strokeLineCrisp(pdf, margin, y + f1H, margin + usableW, y + f1H);
    y += f1H;
  }

  // Table Footer Row 2: Consignment Total
  const f2H = 7.4;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.1);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(
    `${isId ? "Total Konsinyasi" : "Consignment Total"} (${data.incoterm} Makassar)`,
    margin + halfW / 2,
    y + 4.9,
    { align: "center" }
  );

  const f2Vals: { text: string; bold: boolean }[] = isPackingList
    ? [
        { text: `${formatNumber(totalPackages)} Bags`, bold: true },
        { text: `${formatNumber(netWeightKg, 2)} Kg`, bold: true },
        { text: `${formatNumber(grossWeightKg, 2)} Kg`, bold: true },
        { text: `${formatNumber(totalVolumeCbm, 2)} CBM`, bold: true },
      ]
    : isShippingInst
      ? [
          { text: `${formatNumber(totalPackages)} PKGS`, bold: true },
          { text: `${formatNumber(grossWeightKg, 2)} KGS`, bold: true },
          { text: `${formatNumber(totalVolumeCbm, 3)} CBM`, bold: true },
        ]
      : [
          { text: formatNumber(netWeightMT, 2), bold: true },
          { text: "MT", bold: true },
          { text: "-", bold: false },
          { text: `${data.currency} ${formatNumber(data.totalAmount, 2)}`, bold: true },
        ];

  f2Vals.forEach((v, idx) => {
    const ci = idx + 3;
    pdf.setFont("helvetica", v.bold ? "bold" : "normal");
    pdf.setTextColor(...TEXT_DARK);
    fitTextSingleLine(pdf, v.text, colWs[ci] - 2.8, 8.1, 6.0);
    const align = cols[ci].align;
    const tx = align === "right" ? colXs[ci] + colWs[ci] - 1.8 : colXs[ci] + colWs[ci] / 2;
    pdf.text(v.text, tx, y + 4.9, { align });
  });

  for (let i = 3; i < cols.length; i++) {
    strokeLineCrisp(pdf, colXs[i], y, colXs[i], y + f2H);
  }
  strokeLineCrisp(pdf, margin, y + f2H, margin + usableW, y + f2H);
  y += f2H;

  // ROW 5: BOTTOM 50/50 SPLIT FOOTER (pre-measured above)
  // Fill shaded TOTAL bar FIRST, before drawing ANY strokes (prevents missing top/bottom borders!)
  pdf.setFillColor(...SHADE_LIGHT);
  pdf.rect(midX, y, halfW, totalBarH, "F");

  // Left 50% content
  if (isShippingInst) {
    drawCellBlock(
      pdf,
      margin,
      y,
      halfW,
      row5H,
      isId ? "Instruksi Khusus Dokumen & Penanganan" : "Special Documentary & Handling Instructions",
      amountWordsLines
    );
  } else {
    drawCellBlock(pdf, margin, y, halfW, leftTopH, "Amount in Words", amountWordsLines);
    drawCellBlock(
      pdf,
      margin,
      y + leftTopH,
      halfW,
      row5H - leftTopH,
      isId ? "Rincian Bank Penerima (Beneficiary Bank)" : "Beneficiary Bank Details",
      bankLines
    );
    strokeLineCrisp(pdf, margin, y + leftTopH, midX, y + leftTopH);
  }

  // Right 50% — Shaded TOTAL bar text
  const totalBarLabel = isPackingList
    ? isId ? "TOTAL KEMASAN:" : "TOTAL PACKAGES:"
    : isShippingInst
      ? isId ? "TOTAL KARGO:" : "TOTAL CARGO:"
      : `TOTAL (${data.incoterm} MAKASSAR):`;
  const totalBarVal = isPackingList
    ? `${formatNumber(totalPackages)} PKGS (${formatNumber(grossWeightKg, 2)} KGS)`
    : isShippingInst
      ? `${formatNumber(totalPackages)} PKGS | ${formatNumber(grossWeightKg, 2)} KGS | ${formatNumber(totalVolumeCbm, 3)} CBM`
      : `${data.currency} ${formatNumber(data.totalAmount, 2)}`;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.4);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(totalBarLabel, midX + 2.2, y + 5.6);
  const labelW = pdf.getTextWidth(totalBarLabel);
  fitTextSingleLine(pdf, totalBarVal, halfW - labelW - 6.5, 8.6, 6.5);
  pdf.text(totalBarVal, margin + usableW - 2.2, y + 5.6, { align: "right" });

  // Place & Date of Issue
  const pdY = y + totalBarH;
  drawCellBlock(pdf, midX, pdY, qW, placeDateH, isId ? "Tempat Penerbitan" : "Place and Date of Issue", [
    { text: "MAKASSAR, INDONESIA", bold: true, size: 8.1 },
  ]);
  drawCellBlock(pdf, midX + qW, pdY, qW, placeDateH, isId ? "Tanggal Penerbitan" : "Date of Issue", [
    { text: issueDate, bold: true, size: 8.1 },
  ]);

  // Signatory Company
  const scY = pdY + placeDateH;
  drawCellBlock(pdf, midX, scY, halfW, sigCompH, isId ? "Perusahaan Penandatangan" : "Signatory Company", [
    { text: data.exporterName, bold: true, size: 8.4 },
  ]);

  // Authorized Signature & Official Seal
  const sigY = scY + sigCompH;
  const sigH = y + row5H - sigY;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.8);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(isId ? "Tanda Tangan & Cap Resmi" : "Authorized Signature & Official Seal", midX + 2.2, sigY + 4);

  if (data.sellerSignatureImage && data.sellerSignatureImage.startsWith("data:image/")) {
    try {
      const fmt = data.sellerSignatureImage.includes("image/jpeg") ? "JPEG" : "PNG";
      pdf.addImage(data.sellerSignatureImage, fmt, midX + 3, sigY + 5.5, 28, 12);
    } catch {
      // Ignore invalid/corrupted base64 image gracefully
    }
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(data.signatoryName || "Export Director", midX + 2.2, sigY + sigH - 6.2);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.6);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(data.signatoryRole || "Export Director", midX + 2.2, sigY + sigH - 2.3);

  // Stroke all Row 5 dividers AFTER shading so every border is 100% continuous and sharp!
  strokeLineCrisp(pdf, margin, y, margin + usableW, y);
  strokeLineCrisp(pdf, midX, y, midX, y + row5H);
  strokeLineCrisp(pdf, midX, pdY, margin + usableW, pdY);
  strokeLineCrisp(pdf, midX + qW, pdY, midX + qW, scY);
  strokeLineCrisp(pdf, midX, scY, margin + usableW, scY);
  strokeLineCrisp(pdf, midX, sigY, margin + usableW, sigY);

  // Crisp outer frame enclosing entire UN/CEFACT document grid
  strokeRectCrisp(pdf, margin, gridTopY, usableW, y + row5H - gridTopY);

  drawFooterBar(pdf, pageW, pageH, margin, isId);
  return pdf.output("blob");
}

function renderSalesContractPdf(data: ExportDocData, isId: boolean): Blob {
  const { pdf, pageW, pageH, margin, usableW } = createPdfDoc(data);
  const docNo = getDocumentNumber("Sales Contract", isId);
  const issueDate = data.issueDate || getFormattedIssueDate();
  const halfW = usableW / 2;
  let y = margin;

  // Letterhead
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(...NAVY);
  pdf.text(data.exporterName.toUpperCase(), margin + usableW / 2, y + 4.5, { align: "center" });
  y += 6.2;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(data.exporterAddress, margin + usableW / 2, y + 2, { align: "center" });
  y += 4;
  pdf.text(
    `Tel: ${data.exporterPhone || "+62 812-3456-7890"}  |  Email: ${data.exporterEmail || "official@indicoexport.com"}`,
    margin + usableW / 2,
    y + 2,
    { align: "center" }
  );
  y += 4.5;

  // Title Banner
  pdf.setFillColor(...NAVY);
  pdf.rect(margin, y, usableW, 8.5, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11.5);
  pdf.setTextColor(255, 255, 255);
  pdf.text(isId ? "KONTRAK JUAL BELI EKSPOR (SALES CONTRACT)" : "INTERNATIONAL SALES CONTRACT", margin + usableW / 2, y + 5.7, {
    align: "center",
  });
  y += 11;

  // Reference strip
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.setTextColor(...NAVY);
  pdf.text(`${isId ? "No. Kontrak" : "Contract No"}: ${docNo}`, margin, y);
  pdf.text(`${isId ? "Tanggal" : "Date"}: ${issueDate}`, margin + usableW / 2, y, { align: "center" });
  pdf.text(`${isId ? "Ref. PO" : "Buyer PO Ref"}: ${data.poNumber || "PO-EXP-2026-001"}`, margin + usableW, y, { align: "right" });
  y += 2.5;
  strokeLineCrisp(pdf, margin, y, margin + usableW, y);
  y += 3;

  // Parties Grid (2 columns)
  const gap = 4;
  const cardW = (usableW - gap) / 2;
  const sellerLines: CellLine[] = [
    { text: data.exporterName, bold: true, size: 8.6 },
    { text: data.exporterAddress, size: 7.7, color: TEXT_BODY },
    { text: `${isId ? "Diwakili oleh" : "Represented by"}: ${data.signatoryName || "Export Director"} (${data.signatoryRole || "Export Director"})`, size: 7.6, color: TEXT_BODY },
  ];
  const buyerLines: CellLine[] = [
    { text: data.buyerName, bold: true, size: 8.6 },
    { text: `${data.buyerAddress}${data.buyerCountry ? `, ${data.buyerCountry}` : ""}`, size: 7.7, color: TEXT_BODY },
    { text: `Attn: ${data.buyerPicName || "Procurement Director"} (${data.buyerPicRole || "Buyer Representative"})`, size: 7.6, color: TEXT_BODY },
  ];
  const cardH = Math.max(
    measureCellBlock(pdf, isId ? "PIHAK PERTAMA (PENJUAL / THE SELLER)" : "PARTY A (THE SELLER)", sellerLines, cardW),
    measureCellBlock(pdf, isId ? "PIHAK KEDUA (PEMBELI / THE BUYER)" : "PARTY B (THE BUYER)", buyerLines, cardW),
    21
  );
  pdf.setFillColor(...SHADE_LIGHT);
  pdf.rect(margin, y, cardW, 5.2, "F");
  pdf.rect(margin + cardW + gap, y, cardW, 5.2, "F");
  drawCellBlock(pdf, margin, y, cardW, cardH, isId ? "PIHAK PERTAMA (PENJUAL / THE SELLER)" : "PARTY A (THE SELLER)", sellerLines);
  drawCellBlock(pdf, margin + cardW + gap, y, cardW, cardH, isId ? "PIHAK KEDUA (PEMBELI / THE BUYER)" : "PARTY B (THE BUYER)", buyerLines);
  strokeRectCrisp(pdf, margin, y, cardW, cardH);
  strokeRectCrisp(pdf, margin + cardW + gap, y, cardW, cardH);
  y += cardH + 5;

  // Articles
  const articles: { title: string; body: string }[] = [
    {
      title: isId ? "PASAL 1 — KOMODITAS & SPESIFIKASI MUTU" : "ARTICLE 1 — COMMODITY & QUALITY SPECIFICATION",
      body: isId
        ? `Penjual setuju menjual dan Pembeli setuju membeli ${data.productName} (HS Code: ${data.hsCode}), Mutu Ekspor Grade A, Kadar Air <= 2.5%, Mesh 16-18, Kemurnian 99%, bebas kontaminasi sesuai standar ekspor internasional.`
        : `The Seller agrees to sell and the Buyer agrees to purchase ${data.productName} (HS Code: ${data.hsCode}), Grade A Export Quality, Moisture Max 2.5%, Mesh 16-18, Purity 99%, fit for international food-grade export standards.`,
    },
    {
      title: isId ? "PASAL 2 — KUANTITAS & PENGEMASAN" : "ARTICLE 2 — QUANTITY & PACKAGING",
      body: isId
        ? `Total kuantitas ${formatNumber(data.netWeightMT, 2)} Metric Tons (${formatNumber(data.bagsCount)} Karung Kertas Kraft Multiwall @ 20 kg neto dengan lapisan dalam PE Food-Grade), dimuat dalam kontainer 1 x 20' FCL.`
        : `Total quantity of ${formatNumber(data.netWeightMT, 2)} Metric Tons (${formatNumber(data.bagsCount)} Multiwall Kraft Paper Bags @ 20 kg net with food-grade PE inner liner), stuffed in 1 x 20' FCL Dry Container.`,
    },
    {
      title: isId ? "PASAL 3 — HARGA SATUAN & NILAI TOTAL KONTRAK" : "ARTICLE 3 — UNIT PRICE & TOTAL CONTRACT VALUE",
      body: isId
        ? `Harga satuan ${formatMoney(data.unitPricePerMT, data.currency)} per MT (${data.incoterm} ${data.pol}, Incoterms 2020). Nilai total kontrak adalah ${data.currency} ${formatNumber(data.totalAmount, 2)} (Terbilang: ${data.amountInWords}).`
        : `Unit price of ${formatMoney(data.unitPricePerMT, data.currency)} per MT (${data.incoterm} ${data.pol}, Incoterms 2020). Total contract value is ${data.currency} ${formatNumber(data.totalAmount, 2)} (Say: ${data.amountInWords}).`,
    },
    {
      title: isId ? "PASAL 4 — SYARAT PEMBAYARAN & REKENING PENERIMA" : "ARTICLE 4 — PAYMENT TERMS & BENEFICIARY BANK",
      body: isId
        ? `Pembayaran dilakukan melalui ${data.paymentTerms || "Telegraphic Transfer (T/T) 30% DP, 70% terhadap salinan B/L"} ke rekening ${data.bankName || "PT. Bank Mandiri (Persero) Tbk"}, No. Rekening: ${data.bankAccountNo || "152-00-9876543-2"}, SWIFT: ${data.bankSwift || "BMRIIDJA"}, Atas Nama: ${data.exporterName}.`
        : `Payment shall be made by ${data.paymentTerms || "Telegraphic Transfer (T/T) 30% Advance Payment, 70% against Copy of B/L"} to ${data.bankName || "PT. Bank Mandiri (Persero) Tbk"}, Account No: ${data.bankAccountNo || "152-00-9876543-2"}, SWIFT: ${data.bankSwift || "BMRIIDJA"}, Beneficiary: ${data.exporterName}.`,
    },
    {
      title: isId ? "PASAL 5 — PENGAPALAN, DOKUMEN & INSPEKSI" : "ARTICLE 5 — SHIPMENT, DOCUMENTS & INSPECTION",
      body: isId
        ? `Pelabuhan Muat: ${data.pol}. Pelabuhan Tujuan: ${data.pod}. Pengapalan dilaksanakan maksimal 21 hari setelah DP diterima. Dokumen pengapalan meliputi Commercial Invoice, Packing List, Full Set 3/3 Original B/L, Certificate of Origin, dan Phytosanitary Certificate.`
        : `Port of Loading: ${data.pol}. Port of Discharge: ${data.pod}. Shipment within 21 days after advance payment receipt. Shipping documents include Commercial Invoice, Packing List, Full Set 3/3 Original B/L, Certificate of Origin, and Phytosanitary Certificate.`,
    },
    {
      title: isId ? "PASAL 6 — FORCE MAJEURE & PENYELESAIAN SENGKETA" : "ARTICLE 6 — FORCE MAJEURE & DISPUTE RESOLUTION",
      body: isId
        ? `Kedua pihak dibebaskan dari tanggung jawab keterlambatan akibat Force Majeure (bencana alam, perang, larangan pemerintah). Segala perselisihan diselesaikan terlebih dahulu secara musyawarah; bila gagal akan diselesaikan melalui arbitrase sesuai aturan ICC.`
        : `Neither party shall be liable for delays caused by Force Majeure events. Any dispute arising out of this Contract shall be settled amicably; failing which it shall be referred to arbitration under ICC Rules.`,
    },
  ];

  for (const art of articles) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.6);
    const bodyLines = pdf.splitTextToSize(art.body, usableW) as string[];
    const needed = 5 + bodyLines.length * 3.8 + 3.5;
    if (y + needed > pageH - 22) {
      pdf.addPage();
      y = margin + 2;
    }
    pdf.setTextColor(...NAVY);
    pdf.text(art.title, margin, y);
    y += 4;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.2);
    pdf.setTextColor(...TEXT_BODY);
    for (const ln of bodyLines) {
      pdf.text(ln, margin, y);
      y += 3.7;
    }
    y += 2.6;
  }

  // Witness & Dual Signatures
  if (y + 38 > pageH - 14) {
    pdf.addPage();
    y = margin + 4;
  }
  y += 2;
  pdf.setFont("helvetica", "italic");
  pdf.setFontSize(8);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(
    isId
      ? "DEMIKIANLAH, kedua belah pihak telah menandatangani Kontrak Jual Beli ini dalam rangkap dua yang berkekuatan hukum sama."
      : "IN WITNESS WHEREOF, both parties have duly executed this Sales Contract in duplicate, each having equal legal force.",
    margin + usableW / 2,
    y,
    { align: "center" }
  );
  y += 8;

  const sigBoxH = 26;
  // Seller Left
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.setTextColor(...NAVY);
  pdf.text(isId ? "PIHAK PENJUAL (THE SELLER)" : "FOR AND ON BEHALF OF THE SELLER", margin, y);
  pdf.text(isId ? "PIHAK PEMBELI (THE BUYER)" : "FOR AND ON BEHALF OF THE BUYER", margin + halfW + 4, y);
  y += 4;
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(data.exporterName, margin, y);
  pdf.text(data.buyerName, margin + halfW + 4, y);

  if (data.sellerSignatureImage && data.sellerSignatureImage.startsWith("data:image/")) {
    try {
      const fmt = data.sellerSignatureImage.includes("image/jpeg") ? "JPEG" : "PNG";
      pdf.addImage(data.sellerSignatureImage, fmt, margin, y + 2, 28, 12);
    } catch {
      // Ignore image decoding failure
    }
  }

  y += sigBoxH - 8;
  strokeLineCrisp(pdf, margin, y, margin + 62, y);
  strokeLineCrisp(pdf, margin + halfW + 4, y, margin + halfW + 66, y);
  y += 4;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.text(data.signatoryName || "Export Director", margin, y);
  pdf.text(data.buyerPicName || "Authorized Buyer Signatory", margin + halfW + 4, y);
  y += 3.6;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(data.signatoryRole || "Export Director", margin, y);
  pdf.text(data.buyerPicRole || "Procurement Director", margin + halfW + 4, y);

  drawFooterBar(pdf, pageW, pageH, margin, isId);
  return pdf.output("blob");
}

function renderCertificateOfOriginPdf(data: ExportDocData, isId: boolean): Blob {
  const { pdf, pageW, pageH, margin, usableW } = createPdfDoc(data);
  const docNo = getDocumentNumber("Certificate of Origin", isId);
  const issueDate = data.issueDate || getFormattedIssueDate();
  const midX = margin + usableW / 2;
  const halfW = usableW / 2;
  const netWeightKg = Number(data.netWeightMT || 0) * 1000;
  const grossWeightKg =
    data.lineItems && data.lineItems.length > 0
      ? data.lineItems.reduce((sum, it) => sum + (it.grossWeightKg || 0), 0)
      : Math.round(netWeightKg * 1.0125);

  let y = margin;

  // Title Banner
  pdf.setFillColor(...NAVY);
  pdf.rect(margin, y, usableW, 10, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(255, 255, 255);
  pdf.text("CERTIFICATE OF ORIGIN", margin + usableW / 2, y + 6.5, { align: "center" });
  y += 10;

  const gridTopY = y;

  // Row 1: Box 1 Exporter | Reference No & Country Issued
  const box1Lines: CellLine[] = [
    { text: data.exporterName, bold: true, size: 8.8 },
    { text: data.exporterAddress, size: 7.8, color: TEXT_BODY },
    { text: "INDONESIA", bold: true, size: 8 },
  ];
  const boxRefLines: CellLine[] = [
    { text: `Reference No: ${docNo}`, bold: true, size: 8.6 },
    { text: `Issued in: REPUBLIC OF INDONESIA`, bold: true, size: 8.2 },
    { text: `Issue Date: ${issueDate} | PO Ref: ${data.poNumber || "PO-EXP-2026-001"}`, size: 7.7, color: TEXT_BODY },
  ];
  const r1H = Math.max(measureCellBlock(pdf, "1. Goods Consigned From (Exporter's Business Name, Address, Country)", box1Lines, halfW), 24);
  drawCellBlock(pdf, margin, y, halfW, r1H, "1. Goods Consigned From (Exporter's Business Name, Address, Country)", box1Lines);
  drawCellBlock(pdf, midX, y, halfW, r1H, "Certificate Reference & Issuing Country", boxRefLines);
  strokeLineCrisp(pdf, midX, y, midX, y + r1H);
  strokeLineCrisp(pdf, margin, y + r1H, margin + usableW, y + r1H);
  y += r1H;

  // Row 2: Box 2 Consignee | Box 4 For Official Use / Origin Criterion
  const box2Lines: CellLine[] = [
    { text: data.buyerName, bold: true, size: 8.8 },
    { text: `${data.buyerAddress}${data.buyerCountry ? `, ${data.buyerCountry}` : ""}`, size: 7.8, color: TEXT_BODY },
    { text: `Attn: ${data.buyerPicName || "Procurement Director"}`, size: 7.6, color: TEXT_BODY },
  ];
  const box4Lines: CellLine[] = [
    { text: "Origin Criterion: WO (Wholly Obtained / Produced in Indonesia)", bold: true, size: 8.1 },
    { text: `Country of Origin: REPUBLIC OF INDONESIA`, size: 7.8, color: TEXT_BODY },
    { text: `Country of Final Destination: ${(data.buyerCountry || "United Arab Emirates").toUpperCase()}`, size: 7.8, color: TEXT_BODY },
  ];
  const r2H = Math.max(measureCellBlock(pdf, "2. Goods Consigned To (Consignee's Name, Address, Country)", box2Lines, halfW), 24);
  drawCellBlock(pdf, margin, y, halfW, r2H, "2. Goods Consigned To (Consignee's Name, Address, Country)", box2Lines);
  drawCellBlock(pdf, midX, y, halfW, r2H, "4. Origin Declaration & Destination", box4Lines);
  strokeLineCrisp(pdf, midX, y, midX, y + r2H);
  strokeLineCrisp(pdf, margin, y + r2H, margin + usableW, y + r2H);
  y += r2H;

  // Row 3: Box 3 Means of Transport and Route
  const box3Lines: CellLine[] = [
    { text: `Port of Loading: ${data.pol}   |   Port of Discharge: ${data.pod}`, bold: true, size: 8.2 },
    {
      text: `Vessel / Voyage: ${data.vesselName || "KMTC SHIMIZU V.2611N"}   |   B/L No: ${data.blNumber || "KMTC-MKS0091827"}   |   Container: ${data.containerNo || "TGHU 2468135"}`,
      size: 7.8,
      color: TEXT_BODY,
    },
  ];
  const r3H = Math.max(measureCellBlock(pdf, "3. Means of Transport and Route (as far as known)", box3Lines, usableW), 16);
  drawCellBlock(pdf, margin, y, usableW, r3H, "3. Means of Transport and Route (as far as known)", box3Lines);
  strokeLineCrisp(pdf, margin, y + r3H, margin + usableW, y + r3H);
  y += r3H;

  // Row 4: Goods Table (Box 5-9)
  const cooCols = [
    { label: "5. Item", pct: 7, align: "center" as const },
    { label: "6. Marks & Numbers", pct: 15, align: "left" as const },
    { label: "7. Number & Kind of Packages; Description of Goods (HS Code)", pct: 41, align: "left" as const },
    { label: "8. Origin", pct: 8, align: "center" as const },
    { label: "9. Gross Weight", pct: 13, align: "right" as const },
    { label: "10. Invoice", pct: 16, align: "center" as const },
  ];
  const xs: number[] = [];
  const ws: number[] = [];
  let ax = margin;
  for (let i = 0; i < cooCols.length; i++) {
    const w = i === cooCols.length - 1 ? margin + usableW - ax : (usableW * cooCols[i].pct) / 100;
    xs.push(ax);
    ws.push(w);
    ax += w;
  }

  const thH = 9;
  pdf.setFillColor(...SHADE_LIGHT);
  pdf.rect(margin, y, usableW, thH, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.4);
  pdf.setTextColor(...TEXT_DARK);
  cooCols.forEach((c, i) => {
    const wrapped = pdf.splitTextToSize(c.label, ws[i] - 2) as string[];
    const cx = xs[i] + ws[i] / 2;
    const sy = wrapped.length > 1 ? y + 3.4 : y + 5.4;
    wrapped.forEach((ln, idx) => pdf.text(ln, cx, sy + idx * 3, { align: "center" }));
  });
  strokeLineCrisp(pdf, margin, y, margin + usableW, y);
  for (let i = 1; i < cooCols.length; i++) strokeLineCrisp(pdf, xs[i], y, xs[i], y + thH);
  strokeLineCrisp(pdf, margin, y + thH, margin + usableW, y + thH);
  y += thH;

  const bodyH = 44;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text("1", xs[0] + ws[0] / 2, y + 6, { align: "center" });

  drawCellBlock(pdf, xs[1], y, ws[1], bodyH, "", [
    { text: `IEI / ${data.buyerCountry || "EXPORT"}`, bold: true, size: 7.7 },
    { text: `BAGS: 1 - ${formatNumber(data.bagsCount)}`, size: 7.5, color: TEXT_BODY },
    { text: "MADE IN INDONESIA", size: 7.5, color: TEXT_BODY },
  ]);
  drawCellBlock(pdf, xs[2], y, ws[2], bodyH, "", [
    { text: `${formatNumber(data.bagsCount)} Multiwall Kraft Paper Bags`, bold: true, size: 8.2 },
    { text: `${data.productName}`, bold: true, size: 8.6 },
    { text: `HS Code: ${data.hsCode}`, size: 7.8, color: TEXT_BODY },
    { text: `Net Weight: ${formatNumber(netWeightKg, 2)} Kgs (${formatNumber(data.netWeightMT, 2)} MT)`, size: 7.7, color: TEXT_BODY },
    { text: `Incoterm: ${data.incoterm} Makassar`, size: 7.7, color: TEXT_BODY },
  ]);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.text("WO", xs[3] + ws[3] / 2, y + 6, { align: "center" });
  fitTextSingleLine(pdf, `${formatNumber(grossWeightKg, 2)} Kgs`, ws[4] - 3.6, 8.0, 6.2);
  pdf.text(`${formatNumber(grossWeightKg, 2)} Kgs`, xs[4] + ws[4] - 1.8, y + 6, { align: "right" });
  const invNo = getDocumentNumber("Commercial Invoice", isId);
  fitTextSingleLine(pdf, invNo, ws[5] - 3.6, 7.6, 5.6);
  pdf.text(invNo, xs[5] + ws[5] / 2, y + 6, { align: "center" });

  for (let i = 1; i < cooCols.length; i++) strokeLineCrisp(pdf, xs[i], y, xs[i], y + bodyH);
  strokeLineCrisp(pdf, margin, y + bodyH, margin + usableW, y + bodyH);
  y += bodyH;

  // Row 5: Box 11 Exporter Declaration | Box 12 Certification
  const declH = 44;
  drawCellBlock(pdf, margin, y, halfW, declH, "11. Declaration by the Exporter", [
    {
      text: "The undersigned hereby declares that the above details and statements are correct; that all the goods were produced in INDONESIA and comply with the origin requirements specified for these goods.",
      size: 7.6,
      color: TEXT_BODY,
    },
    { text: `Place & Date: MAKASSAR, INDONESIA — ${issueDate}`, bold: true, size: 7.8 },
    { text: `Signatory: ${data.signatoryName || "Export Director"} (${data.signatoryRole || "Export Director"})`, bold: true, size: 7.8 },
  ]);
  drawCellBlock(pdf, midX, y, halfW, declH, "12. Certification (Issuing Authority)", [
    {
      text: "It is hereby certified, on the basis of control carried out, that the declaration by the exporter is correct.",
      size: 7.6,
      color: TEXT_BODY,
    },
    { text: "INSTANSI PENERBIT SKA (IPSKA) / MINISTRY OF TRADE RI", bold: true, size: 7.8 },
    { text: `Place & Date: MAKASSAR, INDONESIA — ${issueDate}`, size: 7.6, color: TEXT_MUTED },
  ]);
  strokeLineCrisp(pdf, midX, y, midX, y + declH);
  strokeRectCrisp(pdf, margin, gridTopY, usableW, y + declH - gridTopY);

  drawFooterBar(pdf, pageW, pageH, margin, isId);
  return pdf.output("blob");
}

function renderIntroductionLetterPdf(data: ExportDocData, isId: boolean): Blob {
  const { pdf, pageW, pageH, margin, usableW } = createPdfDoc(data);
  const docNo = getDocumentNumber("Introduction Letter", isId);
  const issueDate = data.issueDate || getFormattedIssueDate();
  const exporterName = data.exporterName || "PT Nusantara Ekspor Mandiri";
  const exporterCity =
    data.exporterAddress?.split(",").slice(-2).join(",").trim() || "Indonesia";
  const buyerSalutation = data.buyerPicName
    ? `Dear ${data.buyerPicName},`
    : isId
      ? "Dengan hormat,"
      : "Dear Sir/Madam,";
  const tradeTerms = data.paymentTerms || "Irrevocable L/C at Sight / T/T";
  let y = margin + 6;

  // Classic Centered Company Letterhead
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13.5);
  pdf.setTextColor(...NAVY);
  pdf.text(exporterName.toUpperCase(), pageW / 2, y, { align: "center" });
  y += 5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...TEXT_BODY);
  pdf.text(data.exporterAddress || "Indonesia", pageW / 2, y, { align: "center" });
  y += 4.5;
  pdf.setDrawColor(...BORDER_SLATE);
  pdf.setLineWidth(0.35);
  pdf.line(margin, y, pageW - margin, y);
  y += 5;
  pdf.setFontSize(8.2);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(`Ref: ${docNo}`, margin, y);
  pdf.text(
    `Phone: ${data.exporterPhone || "+62 812-3456-7890"}   |   Email: ${data.exporterEmail || "official@indicoexport.com"}`,
    pageW - margin,
    y,
    { align: "right" },
  );

  // Left: Recipient Block | Right: Date
  y += 12;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(data.buyerPicName || data.buyerName || "Purchasing Director", margin, y);
  pdf.setFont("helvetica", "normal");
  pdf.text(issueDate, pageW - margin, y, { align: "right" });

  if (data.buyerPicName && data.buyerName) {
    y += 4.6;
    pdf.text(data.buyerName, margin, y);
  }
  const addr = [data.buyerAddress, data.buyerCountry].filter(Boolean).join("\n") || data.pod;
  for (const line of addr.split("\n")) {
    y += 4.6;
    pdf.text(line.trim(), margin, y);
  }

  // Salutation
  y += 10;
  pdf.setFontSize(9.5);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(buyerSalutation, margin, y);

  // Classic 4-paragraph Introduction / Promotion Letter
  const paragraphs = isId
    ? [
        `Dengan hormat, kami ${exporterName} bermaksud memperkenalkan perusahaan kami sebagai eksportir terpercaya dari Indonesia untuk komoditas ${data.productName} (HS Code: ${data.hsCode}) dengan mutu terjamin dan standar pengemasan ekspor.`,
        `Bersama surat ini, kami lampirkan rincian penawaran serta spesifikasi produk terbaru kami untuk menjadi bahan pertimbangan Bapak/Ibu. Di dalamnya turut tercantum informasi kemasan ekspor (${data.packageType || "kemasan standar ekspor"}, ${data.containerType || "40HC"}), indikasi harga, serta syarat pembayaran (${tradeTerms}).`,
        `Apabila Bapak/Ibu berkesempatan berkunjung ke Indonesia (${exporterCity}), kami dengan senang hati mengundang Anda untuk meninjau fasilitas produksi kami secara langsung guna melihat mutu bahan baku dan proses pengendalian kualitas produk kami. Kami juga siap mengirimkan sampel evaluasi kapan pun diperlukan.`,
        `Apabila ada hal yang dapat kami bantu untuk kebutuhan pengadaan perusahaan Anda, silakan hubungi kami kembali.`,
      ]
    : [
        `We are glad to introduce our company, ${exporterName}, producing and exporting ${data.productName} (HS Code: ${data.hsCode}) with consistent export-grade quality and reliable supply capacity.`,
        `We are pleased to enclose our product specification and catalogue details for your perusal. Inside, you will find our latest grading options, export packaging (${data.packageType || "seaworthy export packaging"}, ${data.containerType || "40HC"}), and standard commercial terms (${tradeTerms}).`,
        `May we suggest that the next time you are in Indonesia (${exporterCity}), you allow us to show you around our production facility, where you can see firsthand the high quality of our raw materials and workmanship. We are also pleased to arrange evaluation samples and our Certificate of Analysis (CoA) upon request.`,
        `Should we be of service in any way, please rest assured of our keen interest and prompt assistance.`,
      ];

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(...TEXT_BODY);
  for (const para of paragraphs) {
    y += 7;
    const wrapped = pdf.splitTextToSize(para, usableW);
    pdf.text(wrapped, margin, y);
    y += wrapped.length * 4.8;
  }

  // Yours faithfully sign-off
  y += 10;
  pdf.setFontSize(9.5);
  pdf.setTextColor(...TEXT_BODY);
  pdf.text(isId ? "Hormat kami," : "Yours faithfully,", margin, y);
  y += 16;
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(data.signatoryName || "Export Manager", margin, y);
  y += 4.6;
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(data.signatoryRole || (isId ? "Manajer Ekspor" : "Export Manager"), margin, y);
  y += 4.5;
  pdf.text(exporterName, margin, y);

  drawFooterBar(pdf, pageW, pageH, margin, isId);
  return pdf.output("blob");
}

function renderQuotationOffersheetPdf(data: ExportDocData, isId: boolean): Blob {
  const { pdf, pageW, pageH, margin, usableW } = createPdfDoc(data);
  const docNo = getDocumentNumber("Quotation", isId);
  const issueDate = data.issueDate || getFormattedIssueDate();
  const exporterName = data.exporterName || "PT Nusantara Ekspor Mandiri";
  const items =
    data.lineItems && data.lineItems.length > 0
      ? data.lineItems
      : [
          {
            id: "1",
            description: data.productName,
            hsCode: data.hsCode,
            quantity: data.bagsCount,
            unit: "Pcs",
            unitPrice: data.bagsCount > 0 ? data.totalAmount / data.bagsCount : data.unitPricePerMT,
            totalAmount: data.totalAmount,
          },
        ];

  const fobAmount = data.fobAmount || items.reduce((s, it) => s + (it.totalAmount ?? it.quantity * it.unitPrice), 0);
  const insuranceAmt = data.insuranceAmount || 0;
  const freightAmt = data.freightAmount || 0;
  const finalTotal = data.totalAmount || fobAmount + insuranceAmt + freightAmt;
  const cur = data.currency || "USD";
  let y = margin + 6;

  // Classic Exporter Letterhead
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13.5);
  pdf.setTextColor(...NAVY);
  pdf.text(exporterName.toUpperCase(), pageW / 2, y, { align: "center" });
  y += 5;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...TEXT_BODY);
  pdf.text(data.exporterAddress || "Indonesia", pageW / 2, y, { align: "center" });
  y += 4.5;
  pdf.setDrawColor(...BORDER_SLATE);
  pdf.setLineWidth(0.35);
  pdf.line(margin, y, pageW - margin, y);
  y += 5;
  pdf.setFontSize(8.2);
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(`Ref: ${docNo}`, margin, y);
  pdf.text(
    `Phone: ${data.exporterPhone || "+62 812-3456-7890"}   |   Email: ${data.exporterEmail || "official@indicoexport.com"}`,
    pageW - margin,
    y,
    { align: "right" },
  );

  // Recipient (Left) + Date (Right)
  y += 10;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(data.buyerPicName || data.buyerName || "Buyer Company", margin, y);
  pdf.setFont("helvetica", "normal");
  pdf.text(issueDate, pageW - margin, y, { align: "right" });
  if (data.buyerPicName && data.buyerName) {
    y += 4.5;
    pdf.text(data.buyerName, margin, y);
  }
  const buyerAddr = [data.buyerAddress, data.buyerCountry].filter(Boolean).join(", ");
  if (buyerAddr) {
    y += 4.5;
    pdf.text(buyerAddr, margin, y);
  }

  // Salutation + Intro
  y += 9;
  pdf.setFontSize(9.5);
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(data.buyerPicName ? `Dear ${data.buyerPicName},` : isId ? "Dengan hormat," : "Dear Sir,", margin, y);
  y += 6.5;
  pdf.setTextColor(...TEXT_BODY);
  const intro = isId
    ? `Terima kasih atas permintaan penawaran Bapak/Ibu. Dengan senang hati kami mengajukan penawaran harga (Offersheet / Quotation) untuk rincian barang berikut:`
    : `Many thanks for your enquiry. We are pleased to quote you the following price for:`;
  const introLines = pdf.splitTextToSize(intro, usableW);
  pdf.text(introLines, margin, y);
  y += introLines.length * 4.8 + 4;

  // Classic Offersheet Item Table (clean top/bottom rules like trade offersheet)
  const colNo = margin;
  const colDesc = margin + 16;
  const colQty = margin + 104;
  const colUnit = margin + 134;
  const colTot = pageW - margin;

  pdf.setDrawColor(...NAVY);
  pdf.setLineWidth(0.5);
  pdf.line(margin, y, pageW - margin, y);
  y += 5;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...NAVY);
  pdf.text(isId ? "No." : "Item No.", colNo, y);
  pdf.text(isId ? "Uraian Barang" : "Description of Goods", colDesc, y);
  pdf.text(isId ? "Kuantitas" : "Quantity", colQty, y);
  pdf.text(isId ? "Harga Satuan" : "Unit Price", colUnit, y);
  pdf.text(isId ? "Total Harga" : "Total Price", colTot, y, { align: "right" });
  y += 2.5;
  pdf.setLineWidth(0.3);
  pdf.line(margin, y, pageW - margin, y);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.8);
  pdf.setTextColor(...TEXT_DARK);
  items.forEach((item, idx) => {
    y += 5.5;
    pdf.text(`${idx + 1}.`, colNo + 2, y);
    const descWrapped = pdf.splitTextToSize(`${item.description}`, 84);
    pdf.text(descWrapped[0] || item.description, colDesc, y);
    pdf.text(`${formatNumber(item.quantity)} ${item.unit || "Pcs"}`, colQty, y);
    pdf.text(formatMoney(item.unitPrice, cur), colUnit, y);
    pdf.text(formatMoney(item.totalAmount ?? item.quantity * item.unitPrice, cur), colTot, y, { align: "right" });
  });

  y += 4;
  pdf.setDrawColor(...BORDER_SLATE);
  pdf.line(margin + 100, y, pageW - margin, y);
  y += 5;
  pdf.setFont("helvetica", "bold");
  pdf.text(`Total FOB ${data.pol || "Origin Port"}`, colQty - 2, y);
  pdf.text(formatMoney(fobAmount, cur), colTot, y, { align: "right" });
  y += 2.5;
  pdf.setDrawColor(...NAVY);
  pdf.setLineWidth(0.45);
  pdf.line(margin, y, pageW - margin, y);

  // Terms Block (Price breakdown, Packing, Shipment, Payment)
  y += 8;
  const lblW = 30;
  const valX = margin + lblW + 4;
  const termRow = (label: string, lines: { left: string; right?: string }[]) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.8);
    pdf.setTextColor(...NAVY);
    pdf.text(label, margin, y);
    pdf.text(":", margin + lblW, y);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(...TEXT_BODY);
    lines.forEach((line, i) => {
      if (i > 0) y += 4.6;
      const wrapped = pdf.splitTextToSize(line.left, usableW - lblW - (line.right ? 46 : 6));
      pdf.text(wrapped, valX, y);
      if (line.right) {
        pdf.setFont("helvetica", i === lines.length - 1 ? "bold" : "normal");
        pdf.text(line.right, pageW - margin - 26, y, { align: "right" });
        pdf.setFont("helvetica", "normal");
      }
      if (wrapped.length > 1) y += (wrapped.length - 1) * 4.5;
    });
    y += 6.5;
  };

  termRow(isId ? "Harga" : "Price", [
    { left: `FOB ${data.pol || "Origin Port"}`, right: formatMoney(fobAmount, cur) },
    ...(insuranceAmt > 0 ? [{ left: isId ? "Asuransi (Insurance)" : "Insurance", right: formatMoney(insuranceAmt, cur) }] : []),
    ...(freightAmt > 0
      ? [{ left: `${isId ? "Angkutan Laut ke" : "Freight to"} ${data.pod}`, right: formatMoney(freightAmt, cur) }]
      : []),
    { left: `${data.incoterm} ${data.pod}`, right: formatMoney(finalTotal, cur) },
  ]);

  termRow(isId ? "Kemasan" : "Packing", [
    {
      left: `${formatNumber(data.bagsCount)} units in ${data.packageType || "export seaworthy cartons"} (Est. Net Weight ${formatNumber(data.netWeightMT, 2)} MT).`,
    },
  ]);

  termRow(isId ? "Pengapalan" : "Shipment", [
    {
      left: isId
        ? `14–21 hari kerja setelah konfirmasi. Muat kontainer via laut (${data.containerType || "40HC"}).`
        : `14–21 working days upon order confirmation. Shipped in container (${data.containerType || "40HC"}) by sea.`,
    },
    {
      left: isId
        ? "Pengapalan parsial tidak diizinkan (Partial shipment is prohibited); transhipment diizinkan sesuai rute pelayaran."
        : "Partial shipment is prohibited. Transhipment is allowed.",
    },
  ]);

  termRow(isId ? "Pembayaran" : "Payment", [
    {
      left: data.paymentTerms || "By opening an Irrevocable Letter of Credit (L/C) at Sight or agreed T/T terms.",
    },
  ]);

  // Closing
  y += 2;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.2);
  pdf.setTextColor(...TEXT_BODY);
  pdf.text(
    isId
      ? "Kami menantikan pesanan berharga dari Bapak/Ibu dan senantiasa siap membantu."
      : "Looking forward to your valued order, meanwhile we remain,",
    margin,
    y,
  );
  y += 8;
  pdf.text(isId ? "Hormat kami," : "Yours faithfully,", margin, y);
  y += 14;
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(...TEXT_DARK);
  pdf.text(exporterName.toUpperCase(), margin, y);
  y += 4.5;
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(...TEXT_MUTED);
  pdf.text(`${data.signatoryName || "Export Manager"} · ${data.signatoryRole || "Export Manager"}`, margin, y);

  drawFooterBar(pdf, pageW, pageH, margin, isId);
  return pdf.output("blob");
}

/**
 * Menghasilkan file PDF vektor resmi (Blob `application/pdf`) secara langsung
 * tanpa membuka dialog cetak browser.
 */
export function exportToPdf(
  docType: DocumentType,
  data: ExportDocData,
  isId: boolean
): Blob {
  if (docType === "Introduction Letter") {
    return renderIntroductionLetterPdf(data, isId);
  }
  if (docType === "Quotation") {
    return renderQuotationOffersheetPdf(data, isId);
  }
  if (docType === "Sales Contract") {
    return renderSalesContractPdf(data, isId);
  }
  if (docType === "Certificate of Origin") {
    return renderCertificateOfOriginPdf(data, isId);
  }
  return renderUnlkTradePdf(docType, data, isId);
}

export interface ExportSetZipResult {
  blob: Blob;
  filename: string;
  docCount: number;
  fileCount: number;
}

/**
 * Mengemas seluruh dokumen dalam set (atau dokumen yang dicentang)
 * menjadi satu arsip `.zip` berisi folder `PDF/` dan `Word/`.
 */
export async function exportDocumentSetToZip(
  docs: DocumentType[],
  data: ExportDocData,
  isId: boolean
): Promise<ExportSetZipResult> {
  const zip = new JSZip();
  const pdfFolder = zip.folder("PDF");
  const wordFolder = zip.folder("Word");
  const dateStamp = new Date().toISOString().slice(0, 10);

  const manifestLines: string[] = [
    "================================================================",
    "EKSPORFLOW — PAKET DOKUMEN EKSPOR (DOCUMENT SET ARCHIVE)",
    "================================================================",
    `Eksportir  : ${data.exporterName}`,
    `Buyer      : ${data.buyerName}${data.buyerCountry ? ` (${data.buyerCountry})` : ""}`,
    `Komoditas  : ${data.productName} (HS ${data.hsCode})`,
    `Incoterm   : ${data.incoterm} | Total: ${data.currency} ${formatNumber(data.totalAmount, 2)}`,
    `Tanggal    : ${dateStamp}`,
    "",
    `DAFTAR DOKUMEN (${docs.length} Dokumen — Tersedia dalam PDF & Word):`,
  ];

  let fileCount = 0;

  for (let i = 0; i < docs.length; i++) {
    const docType = docs[i];
    const indexPrefix = String(i + 1).padStart(2, "0");
    const docSlug = sanitizeFilenameSegment(docType);
    const docNo = getDocumentNumber(docType, isId);
    const docNoSlug = sanitizeFilenameSegment(docNo);
    const baseName = `${indexPrefix}_${docSlug}_${docNoSlug}`;

    const pdfBlob = exportToPdf(docType, data, isId);
    const docxBlob = await exportToDocx(docType, data, isId);

    pdfFolder?.file(`${baseName}.pdf`, pdfBlob);
    wordFolder?.file(`${baseName}.docx`, docxBlob);
    fileCount += 2;

    manifestLines.push(`  ${indexPrefix}. ${docType} (${docNo})`);
    manifestLines.push(`      - PDF/${baseName}.pdf`);
    manifestLines.push(`      - Word/${baseName}.docx`);
  }

  zip.file("DAFTAR_DOKUMEN.txt", manifestLines.join("\n"));

  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const buyerSlug = sanitizeFilenameSegment(data.buyerName || "Ekspor").slice(0, 32) || "Ekspor";
  const filename = `Set_Dokumen_Ekspor_${buyerSlug}_${dateStamp}.zip`;

  return {
    blob,
    filename,
    docCount: docs.length,
    fileCount,
  };
}
