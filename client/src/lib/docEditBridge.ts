import { jsPDF } from "jspdf";
import type { DocumentType } from "@shared/shipment";

export interface SavedDocCanvasSnapshot {
  docType: DocumentType;
  html: string;
  updatedAt: string;
  isLockedSnapshot?: boolean;
  snapshotRev?: number;
  paperSize?: string;
  orientation?: string;
}

export interface DocCanvasBadgeInfo {
  hasCustomEdit: boolean;
  isLockedSnapshot: boolean;
  snapshotRev?: number;
  updatedAt?: string;
}

const STORAGE_PREFIX = "eksporflow:doc-canvas:v1:";

function buildKey(reference: string | undefined, docType: DocumentType): string {
  const safeRef = (reference || "default").trim().toLowerCase().replace(/[^a-z0-9-_]/g, "_");
  return `${STORAGE_PREFIX}${safeRef}:${docType}`;
}

/**
 * Membersihkan atribut sementara editor (contenteditable, outline seleksi) sebelum menyimpan HTML kanvas.
 */
export function sanitizePaperHtmlForExport(paperEl: HTMLElement): string {
  const clone = paperEl.cloneNode(true) as HTMLElement;
  clone.removeAttribute("contenteditable");
  clone.classList.remove("word-editable-mode");
  clone.querySelectorAll("[contenteditable]").forEach((el) => {
    el.removeAttribute("contenteditable");
  });
  // Hapus tombol aksi UI editor / overlay yang tidak boleh muncul di PDF
  clone
    .querySelectorAll(".no-print, .doc-floating-action, .doc-editor-only, [data-editor-ui='true']")
    .forEach((el) => el.remove());
  return clone.outerHTML;
}

export function saveDocCanvasSnapshot(
  reference: string | undefined,
  docType: DocumentType,
  snapshot: Omit<SavedDocCanvasSnapshot, "docType" | "updatedAt"> & { updatedAt?: string },
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: SavedDocCanvasSnapshot = {
      docType,
      html: snapshot.html,
      updatedAt: snapshot.updatedAt || new Date().toISOString(),
      isLockedSnapshot: snapshot.isLockedSnapshot,
      snapshotRev: snapshot.snapshotRev,
      paperSize: snapshot.paperSize,
      orientation: snapshot.orientation,
    };
    window.localStorage.setItem(buildKey(reference, docType), JSON.stringify(payload));
  } catch {
    // Abaikan jika ukuran gambar/HTML melebihi kuota localStorage
  }
}

export function getDocCanvasSnapshot(
  reference: string | undefined,
  docType: DocumentType,
): SavedDocCanvasSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(buildKey(reference, docType));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedDocCanvasSnapshot;
    if (parsed && typeof parsed.html === "string" && parsed.html.length > 50) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function clearDocCanvasSnapshot(reference: string | undefined, docType: DocumentType): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(buildKey(reference, docType));
  } catch {
    // ignore
  }
}

export function getDocCanvasBadgeMap(
  reference: string | undefined,
  docTypes: DocumentType[],
): Record<string, DocCanvasBadgeInfo> {
  const result: Record<string, DocCanvasBadgeInfo> = {};
  for (const doc of docTypes) {
    const snap = getDocCanvasSnapshot(reference, doc);
    if (snap) {
      result[doc] = {
        hasCustomEdit: true,
        isLockedSnapshot: Boolean(snap.isLockedSnapshot),
        snapshotRev: snap.snapshotRev,
        updatedAt: snap.updatedAt,
      };
    }
  }
  return result;
}

/**
 * Merender HTML kanvas yang telah diedit/dikunci di Dokumen Ekspor menjadi PDF A4 tajam
 * menggunakan html2canvas + jsPDF sehingga lampiran di Korespondensi sama persis dengan editor.
 */
export async function renderSavedCanvasToPdfBlob(
  snapshot: SavedDocCanvasSnapshot,
  options: { markAsScannedCopy?: boolean } = {},
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-12000px";
  host.style.top = "0";
  host.style.width = snapshot.orientation === "Landscape" ? "297mm" : "210mm";
  host.style.background = "#ffffff";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  host.innerHTML = snapshot.html;
  document.body.appendChild(host);

  try {
    const target = (host.firstElementChild as HTMLElement) || host;
    target.style.boxShadow = "none";
    target.style.margin = "0";

    const isLandscape = snapshot.orientation === "Landscape";
    const pageW = isLandscape ? 297 : 210;
    const pageH = isLandscape ? 210 : 297;
    const pdf = new jsPDF({
      orientation: isLandscape ? "landscape" : "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    await new Promise<void>((resolve, reject) => {
      try {
        void pdf.html(target, {
          x: 0,
          y: 0,
          width: pageW,
          windowWidth: target.scrollWidth || (isLandscape ? 1122 : 794),
          autoPaging: "text",
          html2canvas: {
            scale: 1.8,
            useCORS: true,
            logging: false,
          },
          callback: () => resolve(),
        });
      } catch (err) {
        reject(err);
      }
    });

    if (options.markAsScannedCopy && !snapshot.html.includes("SCANNED COPY")) {
      const totalPages = pdf.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        pdf.setTextColor(220, 38, 38);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(34);
        pdf.text("SCANNED COPY", pageW / 2, pageH / 2, {
          align: "center",
          angle: 28,
        });
      }
    }

    return pdf.output("blob");
  } catch {
    return null;
  } finally {
    host.remove();
  }
}
