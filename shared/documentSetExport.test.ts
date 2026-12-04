import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { exportToPdf, exportDocumentSetToZip } from "@/lib/documentSetExport";
import type { ExportDocData } from "@/lib/documentExporters";
import type { DocumentType } from "@shared/shipment";

const SAMPLE_DATA: ExportDocData = {
  exporterName: "PT. INDICO EXPORT INDONESIA",
  exporterAddress: "Jl. Adiyaksa Baru No. 1B, Makassar, Sulawesi Selatan 90231, Indonesia",
  exporterPhone: "+62 812-3456-7890",
  exporterEmail: "official@indicoexport.com",
  buyerName: "Hamburg Roasters B.V.",
  buyerAddress: "Speicherstadt Am Sandtorkai 44, 20457 Hamburg",
  buyerCountry: "Germany",
  buyerPicName: "Lukas Meyer",
  buyerPicRole: "Procurement Director",
  buyerPhone: "+49 40 3289 1120",
  buyerEmail: "procurement@hamburgroasters.de",
  signatoryName: "Muhajirin Fatona",
  signatoryRole: "Export Director",
  poNumber: "PO-HR-2026-084",
  bankName: "PT. Bank Mandiri (Persero) Tbk",
  bankAddress: "Jl. Boulevard, Panakkukang, Makassar, Indonesia",
  bankAccountNo: "152-00-9876543-2",
  bankSwift: "BMRIIDJA",
  paymentTerms: "30% DP, 70% against Copy of B/L",
  pol: "Makassar Port, Indonesia",
  pod: "Port of Hamburg, Germany",
  incoterm: "CIF",
  currency: "USD",
  productName: "Palm Sugar",
  hsCode: "1702.90",
  bagsCount: 18000,
  netWeightMT: 360,
  unitPricePerMT: 1990,
  totalAmount: 42139694.12,
  amountInWords: "UNITED STATES DOLLARS FORTY-TWO MILLION ONE HUNDRED THIRTY-NINE THOUSAND SIX HUNDRED NINETY-FOUR AND 12/100 CENTS",
};

const ALL_SIX_DOCS: DocumentType[] = [
  "Proforma Invoice",
  "Sales Contract",
  "Commercial Invoice",
  "Packing List",
  "Certificate of Origin",
  "Shipping Instruction",
];

describe("documentSetExport (PDF & ZIP bundling)", () => {
  it("generates valid vector PDF blobs for all 6 export document types", async () => {
    for (const docType of ALL_SIX_DOCS) {
      const blob = exportToPdf(docType, SAMPLE_DATA, false);
      expect(blob.size).toBeGreaterThan(1500);
      const header = new TextDecoder().decode((await blob.arrayBuffer()).slice(0, 5));
      expect(header).toBe("%PDF-");
    }
  });

  it("bundles all 6 documents into a single valid ZIP archive with PDF and Word folders", async () => {
    const result = await exportDocumentSetToZip(ALL_SIX_DOCS, SAMPLE_DATA, false);
    expect(result.docCount).toBe(6);
    expect(result.fileCount).toBe(12);
    expect(result.filename).toMatch(/^Set_Dokumen_Ekspor_Hamburg_Roasters_B-V_\d{4}-\d{2}-\d{2}\.zip$/);

    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    const entries = Object.keys(zip.files).filter((name) => !zip.files[name].dir);

    const pdfFiles = entries.filter((name) => name.startsWith("PDF/") && name.endsWith(".pdf"));
    const wordFiles = entries.filter((name) => name.startsWith("Word/") && name.endsWith(".docx"));

    expect(pdfFiles).toHaveLength(6);
    expect(wordFiles).toHaveLength(6);
    expect(entries).toContain("DAFTAR_DOKUMEN.txt");

    // Verify first PDF and first DOCX inside ZIP have authentic binary headers
    const firstPdfBytes = await zip.file(pdfFiles[0])!.async("uint8array");
    expect(new TextDecoder().decode(firstPdfBytes.slice(0, 5))).toBe("%PDF-");

    const firstDocxBytes = await zip.file(wordFiles[0])!.async("uint8array");
    expect(firstDocxBytes[0]).toBe(0x50); // 'P'
    expect(firstDocxBytes[1]).toBe(0x4b); // 'K'
  });

  it("bundles only checked documents when a subset is selected", async () => {
    const subset: DocumentType[] = ["Proforma Invoice", "Commercial Invoice"];
    const result = await exportDocumentSetToZip(subset, SAMPLE_DATA, true);
    expect(result.docCount).toBe(2);
    expect(result.fileCount).toBe(4);

    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    const entries = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
    expect(entries.filter((e) => e.endsWith(".pdf"))).toHaveLength(2);
    expect(entries.filter((e) => e.endsWith(".docx"))).toHaveLength(2);
  });
});
