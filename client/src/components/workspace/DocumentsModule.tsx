import type { ApprovalDecision } from "@/hooks/useWorkspaceFlow";
import { formatMoney, formatNumber, numberToWords } from "@shared/format";
import type { Pricing } from "@shared/pricing";
import type { ScreenId } from "@shared/risk";
import {
  type ContainerCalc,
  type DocumentOrientation,
  type DocumentTemplate,
  type DocumentType,
  type LineItem,
  type PaperSize,
  type PreviewLanguage,
  type Shipment,
  getPaperSizeSpec,
  getDocMargins,
  DEFAULT_INDICO_LOGO,
} from "@shared/shipment";
import { ExportDocCreator } from "./ExportDocCreator";
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  CreditCard,
  Crop,
  FileCheck2,
  FileSignature,
  FileText,
  FileDown,
  FileSpreadsheet,
  Globe,
  FileCode,
  Landmark,
  Languages,
  LayoutTemplate,
  Mail,
  MapPin,
  MoreHorizontal,
  PenTool,
  Phone,
  Plus,
  Edit3,
  Printer,
  Palette,
  RotateCcw,
  Sliders,
  Ruler,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  Stamp,
  FileSearch,
  Trash2,
  Upload,
  UploadCloud,
  X,
  Lock,
  History,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { SnapshotFinalizeModal, SnapshotHistoryModal } from "./SnapshotModals";
import {
  calculateDocumentItems,
  calculateDocumentTotals,
} from "@/lib/documents";
import {
  GeometricTopDecorations,
  GeometricFooterDecorations,
  GeometricRibbonStrip,
  GEOMETRIC_STYLES,
  normalizeGeometricStyle,
} from "./GeometricLetterheadPolygons";
import { Field, SelectField } from "./Primitives";
import { DocWordRibbon } from "./DocWordRibbon";
import { DocumentShapeItem } from "./DocumentShapeItem";
import { DigitalSignatureModal } from "./DigitalSignatureModal";
import { DocumentAiScreeningModal } from "./DocumentAiScreeningModal";
import { BusinessCardOcrModal } from "./BusinessCardOcrModal";
import { LogoCropModal } from "./LogoCropModal";
import { extractLetterheadFromFile } from "@/lib/letterheadExtractor";
import {
  exportToDocx,
  exportToXlsx,
  exportToHtml,
  exportToTxt,
  downloadBlob,
  getDocumentNumber,
  type ExportFormat,
  type ExportDocData,
} from "@/lib/documentExporters";
import { exportToPdf, exportDocumentSetToZip } from "@/lib/documentSetExport";
import { sanitizePaperHtmlForExport, saveDocCanvasSnapshot } from "@/lib/docEditBridge";
import {
  registerShipmentHistoryBridge,
  pushEditorHistory,
  performEditorUndo,
  performEditorRedo,
  resetEditorHistory,
  saveActiveSelection,
  stepSelectedBlockSpacingPx,
  applyAlignmentToSelection,
  toggleSelectionBold,
  toggleSelectionItalic,
  toggleSelectionUnderline,
} from "@/lib/wordEditorEngine";

export function DocumentsModule({
  shipment,
  activeShipmentId,
  update,
  updateLineItems,
  pricing,
  container,
  selectedDocument,
  setSelectedDocument,
  printDocument,
  navigate,
  isDemo = false,
}: {
  shipment: Shipment;
  activeShipmentId?: string | null;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  updateLineItems?: (items: LineItem[]) => void;
  pricing: Pricing;
  container: ContainerCalc;
  selectedDocument: DocumentType;
  setSelectedDocument: (doc: DocumentType) => void;
  printDocument: () => void;
  navigate: (screen: ScreenId) => void;
  effectiveApprovalStatus: ApprovalDecision;
  isDemo?: boolean;
}) {
  const ALL_DOC_TYPES: DocumentType[] = [
    "Introduction Letter",
    "Quotation",
    "Proforma Invoice",
    "Sales Contract",
    "Commercial Invoice",
    "Packing List",
    "Shipping Instruction",
  ];

  const hasDocumentData = Boolean(
    shipment.buyer?.trim() || shipment.product?.trim()
  );
  const currentShipmentId = activeShipmentId || shipment.id || null;
  const docSetStorageKey = `eksporflow_doc_set_v2::${currentShipmentId || shipment.reference || "default"}`;

  const formatShortDate = (d = new Date()) =>
    d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

  const readSavedDocSet = (key: string): { docs: DocumentType[]; dates: Record<string, string>; cleared?: boolean } | null => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.docs)) {
        return {
          docs: parsed.docs.filter((d: any) => ALL_DOC_TYPES.includes(d)),
          dates: parsed.dates && typeof parsed.dates === "object" ? parsed.dates : {},
          cleared: Boolean(parsed.cleared),
        };
      }
    } catch {
      // ignore storage errors
    }
    return null;
  };

  const persistDocSet = (key: string, docs: DocumentType[], dates: Record<string, string>, cleared = false) => {
    try {
      window.localStorage.setItem(key, JSON.stringify({ docs, dates, cleared }));
    } catch {
      // ignore storage errors
    }
  };

  const initialSavedSet = typeof window !== "undefined" ? readSavedDocSet(docSetStorageKey) : null;
  const initiallyHasDocs = Boolean(
    (initialSavedSet && initialSavedSet.docs.length > 0) ||
      (!initialSavedSet?.cleared && (isDemo || hasDocumentData))
  );

  const [docSetTypes, setDocSetTypes] = useState<DocumentType[]>(() => {
    if (initialSavedSet && initialSavedSet.docs.length > 0) return initialSavedSet.docs;
    if (!initialSavedSet?.cleared && (isDemo || hasDocumentData)) return [...ALL_DOC_TYPES];
    return [];
  });
  const [docSetDates, setDocSetDates] = useState<Record<string, string>>(() => {
    if (initialSavedSet?.dates) return initialSavedSet.dates;
    const today = formatShortDate();
    return Object.fromEntries(ALL_DOC_TYPES.map((t) => [t, today]));
  });
  const [viewMode, setViewMode] = useState<"empty" | "set_list" | "editor">(() =>
    initiallyHasDocs ? "set_list" : "empty"
  );
  const userClearedSetRef = useRef<boolean>(Boolean(initialSavedSet?.cleared));

  // Modals & menus for the 4-stage IncoDocs workflow
  const [isDocPickerOpen, setIsDocPickerOpen] = useState(false);
  const [pickerSelection, setPickerSelection] = useState<DocumentType[]>(["Proforma Invoice"]);
  const [isMasterModalOpen, setIsMasterModalOpen] = useState(false);
  const [pendingDocsForMaster, setPendingDocsForMaster] = useState<DocumentType[]>([]);
  const [selectedTableDocs, setSelectedTableDocs] = useState<DocumentType[]>([]);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [openRowMenuDoc, setOpenRowMenuDoc] = useState<DocumentType | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // Sync automatically when shipment finishes hydrating from DB (returning customers land straight on Gambar 4)
  useEffect(() => {
    const saved = readSavedDocSet(docSetStorageKey);
    if (saved) {
      userClearedSetRef.current = Boolean(saved.cleared);
      if (saved.docs.length > 0) {
        setDocSetTypes(saved.docs);
        setDocSetDates((prev) => ({ ...prev, ...saved.dates }));
        setViewMode((prev) => (prev === "empty" ? "set_list" : prev));
        return;
      }
      if (saved.cleared) {
        setDocSetTypes([]);
        setViewMode("empty");
        return;
      }
    }
    if (!userClearedSetRef.current && (isDemo || hasDocumentData)) {
      const today = formatShortDate();
      setDocSetTypes((prev) => (prev.length > 0 ? prev : [...ALL_DOC_TYPES]));
      setDocSetDates((prev) =>
        Object.keys(prev).length > 0 ? prev : Object.fromEntries(ALL_DOC_TYPES.map((t) => [t, today]))
      );
      setViewMode((prev) => (prev === "empty" ? "set_list" : prev));
    }
  }, [docSetStorageKey, isDemo, hasDocumentData]);

  useEffect(() => {
    if (!ALL_DOC_TYPES.includes(selectedDocument)) {
      setSelectedDocument("Proforma Invoice");
    }
  }, [selectedDocument]);

  const addDocsToSet = (typesToAdd: DocumentType[]) => {
    const today = formatShortDate();
    const merged = Array.from(new Set([...docSetTypes, ...typesToAdd]));
    const nextDates = { ...docSetDates };
    for (const t of typesToAdd) {
      if (!nextDates[t]) nextDates[t] = today;
    }
    userClearedSetRef.current = false;
    setDocSetTypes(merged);
    setDocSetDates(nextDates);
    persistDocSet(docSetStorageKey, merged, nextDates, false);
    return merged;
  };

  const removeDocFromSet = (docTypeToRemove: DocumentType) => {
    const next = docSetTypes.filter((t) => t !== docTypeToRemove);
    setDocSetTypes(next);
    setSelectedTableDocs((prev) => prev.filter((t) => t !== docTypeToRemove));
    const cleared = next.length === 0;
    userClearedSetRef.current = cleared;
    persistDocSet(docSetStorageKey, next, docSetDates, cleared);
    if (cleared) {
      setViewMode("empty");
    } else if (selectedDocument === docTypeToRemove) {
      setSelectedDocument(next[0]);
    }
    toast.info(`${docTypeToRemove} dihapus dari set dokumen.`);
  };

  const openDocumentPicker = () => {
    const remaining = ALL_DOC_TYPES.filter((t) => !docSetTypes.includes(t));
    setPickerSelection(remaining.length > 0 ? [remaining[0]] : ["Proforma Invoice"]);
    setIsDocPickerOpen(true);
  };

  const togglePickerDoc = (t: DocumentType) => {
    setPickerSelection((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  };

  const handleManualWriteFromPicker = () => {
    if (pickerSelection.length === 0) {
      toast.error("Pilih minimal 1 dokumen terlebih dahulu.");
      return;
    }
    addDocsToSet(pickerSelection);
    setSelectedDocument(pickerSelection[0]);
    setIsEditMode(true);
    setIsDocPickerOpen(false);
    setViewMode("editor");
    toast.success(`Mode Tulis Manual dibuka untuk ${pickerSelection[0]}`, {
      description: "Klik langsung area teks atau kolom di lembar dokumen untuk mengetik.",
    });
  };

  const handleOpenMasterPopupFromPicker = () => {
    if (pickerSelection.length === 0) {
      toast.error("Pilih minimal 1 dokumen terlebih dahulu.");
      return;
    }
    setPendingDocsForMaster(pickerSelection);
    setSelectedDocument(pickerSelection[0]);
    setIsDocPickerOpen(false);
    setIsMasterModalOpen(true);
  };

  const handleResetDocSetToNew = () => {
    userClearedSetRef.current = true;
    setDocSetTypes([]);
    setSelectedTableDocs([]);
    persistDocSet(docSetStorageKey, [], {}, true);
    setIsMoreMenuOpen(false);
    setViewMode("empty");
    toast.info("Set dokumen dikosongkan. Siap membuat set dokumen baru.");
  };

  const [isSnapshotModalOpen, setIsSnapshotModalOpen] = useState(false);
  const [isSnapshotHistoryOpen, setIsSnapshotHistoryOpen] = useState(false);

  const snapshotsQuery = trpc.snapshots.list.useQuery(
    { shipmentId: currentShipmentId || "" },
    { enabled: !!currentShipmentId }
  );

  const snapshotsList = (snapshotsQuery.data as any[]) || [];
  const latestSnapshotForDoc = snapshotsList.find(
    (s: any) => s.documentType.toLowerCase() === selectedDocument.toLowerCase()
  );

  const canvasSaveTimerRef = useRef<number | null>(null);
  const capturePaperCanvasToBridge = (opts?: { isLockedSnapshot?: boolean; snapshotRev?: number }) => {
    const paperEl = document.querySelector(".paper-document") as HTMLElement | null;
    if (!paperEl) return;
    saveDocCanvasSnapshot(shipment.reference, selectedDocument, {
      html: sanitizePaperHtmlForExport(paperEl),
      isLockedSnapshot: opts?.isLockedSnapshot,
      snapshotRev: opts?.snapshotRev,
      paperSize: shipment.paperSize || "A4",
      orientation: shipment.documentOrientation || "Portrait",
    });
  };

  const scheduleCanvasBridgeSave = () => {
    if (canvasSaveTimerRef.current) {
      window.clearTimeout(canvasSaveTimerRef.current);
    }
    canvasSaveTimerRef.current = window.setTimeout(() => {
      capturePaperCanvasToBridge();
    }, 350);
  };

  const createSnapshotMutation = trpc.snapshots.create.useMutation({
    onSuccess: (data) => {
      capturePaperCanvasToBridge({ isLockedSnapshot: true, snapshotRev: data.revision });
      toast.success(
        `Snapshot ${data.documentType} (Rev ${data.revision}) berhasil dikunci!`,
        {
          description: `Hash: ${data.contentHashSha256.substring(0, 16)}... Dokumen immutable dan tersimpan di audit trail.`,
        }
      );
      setIsSnapshotModalOpen(false);
      snapshotsQuery.refetch();
    },
    onError: (err) => {
      toast.error("Gagal mengunci snapshot dokumen", {
        description: err.message,
      });
    },
  });

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDownloadMenuOpen, setIsDownloadMenuOpen] = useState(false);
  const [isReviewMenuOpen, setIsReviewMenuOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isWordRibbonOpen, setIsWordRibbonOpen] = useState(true);
  const [isEditMode, setIsEditMode] = useState<boolean>(() => !initiallyHasDocs);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [signatureParty, setSignatureParty] = useState<"seller" | "buyer">("seller");
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);

  // Listen for shape focus events from ribbon
  useEffect(() => {
    const handleShapeFocus = (e: any) => {
      if (e.detail?.shapeId) {
        setSelectedShapeId(e.detail.shapeId);
      } else if (e.detail?.hasShape === false) {
        setSelectedShapeId(null);
      }
    };
    window.addEventListener("eksporflow:shape-focus", handleShapeFocus);
    return () => window.removeEventListener("eksporflow:shape-focus", handleShapeFocus);
  }, []);
  const [isAiScreeningOpen, setIsAiScreeningOpen] = useState(false);
  const [isBusinessCardOcrOpen, setIsBusinessCardOcrOpen] = useState(false);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const reviewMenuRef = useRef<HTMLDivElement>(null);

  const docMargins = getDocMargins(shipment);
  const paperSpec = getPaperSizeSpec(shipment.paperSize);
  const isLandscape = shipment.documentOrientation === "Landscape";
  const paperWidthMm = isLandscape ? paperSpec.heightMm : paperSpec.widthMm;

  const shipmentRef = useRef(shipment);
  shipmentRef.current = shipment;

  const trackedUpdate = <K extends keyof Shipment>(key: K, value: Shipment[K]) => {
    if (shipmentRef.current[key] !== value) {
      pushEditorHistory(`shipment:${String(key)}`);
    }
    update(key, value);
  };

  useEffect(() => {
    return registerShipmentHistoryBridge(
      () => ({ ...shipmentRef.current }),
      (restoredState) => {
        const current = shipmentRef.current;
        for (const k of Object.keys(restoredState) as (keyof Shipment)[]) {
          if (current[k] !== restoredState[k]) {
            update(k, restoredState[k] as Shipment[typeof k]);
          }
        }
      }
    );
  }, [update]);

  useEffect(() => {
    resetEditorHistory();
  }, [selectedDocument]);

  // Clean up any leftover dummy "THYNK UNLIMITED" banner and auto-convert to Geometris Modern for PT. Indico Export Indonesia
  useEffect(() => {
    if (
      shipment.exporter === "THYNK UNLIMITED" ||
      shipment.letterheadBannerImage === "/letterhead_teal_header.png" ||
      !shipment.letterheadImage
    ) {
      update("letterheadImage", DEFAULT_INDICO_LOGO);
      if (shipment.exporter === "THYNK UNLIMITED") {
        update("letterheadLayout", "left");
        update("letterheadMode", "standard");
        update("letterheadDividerColor", "#005f73");
        update("letterheadDividerStyle", "single");
        update("letterheadBannerImage", "");
        update("letterheadFooterImage", "");
        update("letterheadFooterEnabled", true);
        update("letterheadFullPageBgEnabled", false);
        update("letterheadShowAddress", true);
        update("exporter", "PT. INDICO EXPORT INDONESIA");
        update("letterheadText", "PT. INDICO EXPORT INDONESIA");
        update("exporterContact", "Tel: +62 812-3456-7890 | Email: official@indicoexport.com | Web: www.indicoexport.com");
      }
    }
  }, []);

  useEffect(() => {
    const handleUndoRedoShortcut = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === "z" && !e.shiftKey) {
          e.preventDefault();
          if (performEditorUndo()) {
            toast.info("Perubahan diurungkan (Undo)");
          }
        } else if (key === "y" || (key === "z" && e.shiftKey)) {
          e.preventDefault();
          if (performEditorRedo()) {
            toast.info("Perubahan diulangi (Redo)");
          }
        } else if (key === "b") {
          e.preventDefault();
          toggleSelectionBold();
        } else if (key === "i") {
          e.preventDefault();
          toggleSelectionItalic();
        } else if (key === "u") {
          e.preventDefault();
          toggleSelectionUnderline();
        } else if (key === "l") {
          e.preventDefault();
          if (applyAlignmentToSelection("left")) {
            toast.success("Rata kiri diterapkan pada teks/sel terpilih");
          }
        } else if (key === "e") {
          e.preventDefault();
          if (applyAlignmentToSelection("center")) {
            toast.success("Rata tengah diterapkan pada teks/sel terpilih");
          }
        } else if (key === "r") {
          e.preventDefault();
          if (applyAlignmentToSelection("right")) {
            toast.success("Rata kanan diterapkan pada teks/sel terpilih");
          }
        } else if (key === "j") {
          e.preventDefault();
          if (applyAlignmentToSelection("justify")) {
            toast.success("Rata justify diterapkan pada teks/sel terpilih");
          }
        }
      }
    };
    window.addEventListener("keydown", handleUndoRedoShortcut);
    return () => window.removeEventListener("keydown", handleUndoRedoShortcut);
  }, []);

  const handleOpenSignatureModal = (party: "seller" | "buyer" = "seller") => {
    setSignatureParty(party);
    setIsSignatureModalOpen(true);
  };

  const handleResetDocument = () => {
    pushEditorHistory("reset-document");
    setEditorKey((prev) => prev + 1);
    toast.success("Dokumen berhasil di-reset ke template standar sistem!");
  };

  // Ensure body focus class is cleaned up so standard layout is never broken
  useEffect(() => {
    document.body.classList.remove("doc-word-focus-mode");
  }, [isEditMode]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target as Node)) {
        setIsDownloadMenuOpen(false);
      }
      if (reviewMenuRef.current && !reviewMenuRef.current.contains(event.target as Node)) {
        setIsReviewMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setIsMoreMenuOpen(false);
      }
      const target = event.target as HTMLElement | null;
      if (!target?.closest("[data-doc-row-menu]")) {
        setOpenRowMenuDoc(null);
      }
    }
    if (isDownloadMenuOpen || isReviewMenuOpen || isMoreMenuOpen || openRowMenuDoc) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDownloadMenuOpen, isReviewMenuOpen, isMoreMenuOpen, openRowMenuDoc]);

  // Interactive Table Column Resizing, Active Cell Focus & Tab Key Navigation (Word Table Mode)
  useEffect(() => {
    if (viewMode !== "editor" || !isEditMode) return;

    const paperEl = document.querySelector(".paper-document");
    if (!paperEl) return;

    // 1. Cell, Table & Document Box Focus Tracking (Word Table & Box Mode)
    // State and handlers for Word-style Table Cell Blocking & Merging
    let isCellSelecting = false;
    let selectStartCell: HTMLTableCellElement | null = null;
    let selectStartTable: HTMLTableElement | null = null;

    const clearCellSelection = () => {
      paperEl.querySelectorAll("td.table-cell-selected, th.table-cell-selected, td.active-cell, th.active-cell, table.active-table, .active-doc-box").forEach((el) => {
        el.classList.remove("table-cell-selected", "active-cell", "active-table", "active-doc-box");
      });
      const pill = document.querySelector(".floating-merge-pill");
      if (pill) pill.remove();
    };

    const updateFloatingMergePill = () => {
      const selected = Array.from(
        paperEl.querySelectorAll("td.table-cell-selected, th.table-cell-selected")
      ) as HTMLTableCellElement[];
      let pill = document.querySelector(".floating-merge-pill") as HTMLElement | null;
      if (selected.length < 2) {
        if (pill) pill.remove();
        return;
      }
      if (!pill) {
        pill = document.createElement("div");
        pill.className = "floating-merge-pill";
        document.body.appendChild(pill);
      }
      const lastCell = selected[selected.length - 1];
      const rect = lastCell.getBoundingClientRect();
      pill.style.position = "absolute";
      pill.style.zIndex = "9999";
      pill.style.top = `${Math.max(10, rect.top + window.scrollY - 36)}px`;
      pill.style.left = `${rect.left + window.scrollX}px`;
      pill.innerHTML = `
        <span style="display:flex;align-items:center;gap:4px;"><b>${selected.length} Sel Terpilih</b></span>
        <button type="button" class="btn-merge-action" style="background:#0f172a;color:#fff;border:none;padding:2px 8px;border-radius:4px;font-weight:600;font-size:11px;cursor:pointer;">Gabung Sel</button>
        <button type="button" class="btn-merge-cancel" style="background:transparent;color:#94a3b8;border:none;padding:2px 6px;cursor:pointer;">✕</button>
      `;
      pill.querySelector(".btn-merge-action")?.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        mergeSelectedCells();
      });
      pill.querySelector(".btn-merge-cancel")?.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        clearCellSelection();
      });
    };

    const selectCellsBetween = (startCell: HTMLTableCellElement, endCell: HTMLTableCellElement) => {
      const table = startCell.closest("table");
      if (!table || table !== endCell.closest("table")) return;

      const rows = Array.from(table.querySelectorAll("tr")) as HTMLTableRowElement[];
      const r1 = rows.indexOf(startCell.closest("tr") as HTMLTableRowElement);
      const r2 = rows.indexOf(endCell.closest("tr") as HTMLTableRowElement);
      if (r1 === -1 || r2 === -1) return;

      const minR = Math.min(r1, r2);
      const maxR = Math.max(r1, r2);

      const c1 = Array.from(startCell.parentElement?.children || []).indexOf(startCell);
      const c2 = Array.from(endCell.parentElement?.children || []).indexOf(endCell);
      const minC = Math.min(c1, c2);
      const maxC = Math.max(c1, c2);

      paperEl.querySelectorAll("td.table-cell-selected, th.table-cell-selected").forEach((el) => {
        el.classList.remove("table-cell-selected");
      });

      for (let r = minR; r <= maxR; r++) {
        const rowCells = Array.from(rows[r].children) as HTMLTableCellElement[];
        for (let c = minC; c <= maxC; c++) {
          if (rowCells[c]) {
            rowCells[c].classList.add("table-cell-selected");
          }
        }
      }
    };

    const mergeSelectedCells = () => {
      const blockedCells = Array.from(
        paperEl.querySelectorAll("td.table-cell-selected, th.table-cell-selected, td.active-cell, th.active-cell")
      ) as HTMLTableCellElement[];
      const uniqueSelected = Array.from(new Set(blockedCells));

      if (uniqueSelected.length >= 2) {
        const rowGroups = new Map<HTMLTableRowElement, HTMLTableCellElement[]>();
        uniqueSelected.forEach((c) => {
          const tr = c.closest("tr");
          if (tr) {
            if (!rowGroups.has(tr)) rowGroups.set(tr, []);
            rowGroups.get(tr)!.push(c);
          }
        });

        let totalMerged = 0;
        let firstBaseCell: HTMLTableCellElement | null = null;

        rowGroups.forEach((cellsInRow, tr) => {
          if (cellsInRow.length >= 2) {
            const allTrCells = Array.from(tr.children) as HTMLTableCellElement[];
            cellsInRow.sort((a, b) => allTrCells.indexOf(a) - allTrCells.indexOf(b));

            const baseCell = cellsInRow[0];
            if (!firstBaseCell) firstBaseCell = baseCell;

            for (let i = 1; i < cellsInRow.length; i++) {
              const nextCell = cellsInRow[i];
              baseCell.colSpan = (baseCell.colSpan || 1) + (nextCell.colSpan || 1);
              if (nextCell.innerText.trim()) {
                baseCell.innerHTML = baseCell.innerHTML.trim()
                  ? `${baseCell.innerHTML} ${nextCell.innerHTML}`
                  : nextCell.innerHTML;
              }
              nextCell.remove();
              totalMerged++;
            }
          }
        });

        clearCellSelection();
        const finalBase = firstBaseCell as HTMLTableCellElement | null;
        if (finalBase) {
          finalBase.classList.add("active-cell");
          (window as any).__eksporflow_active_cell = finalBase;
        }
        toast.success(`Berhasil menggabungkan ${totalMerged + 1} sel tabel! (Colspan: ${finalBase?.colSpan || 1})`);
        return;
      }

      // Single active cell fallback: merge with next or previous sibling
      const activeCell =
        ((window as any).__eksporflow_active_cell as HTMLTableCellElement | null) ||
        (paperEl.querySelector("td.active-cell, th.active-cell") as HTMLTableCellElement | null);
      if (activeCell) {
        const next =
          (activeCell.nextElementSibling as HTMLTableCellElement | null) ||
          (activeCell.previousElementSibling as HTMLTableCellElement | null);
        if (next) {
          const targetBase = activeCell.nextElementSibling ? activeCell : next;
          const toRemove = activeCell.nextElementSibling ? next : activeCell;
          targetBase.colSpan = (targetBase.colSpan || 1) + (toRemove.colSpan || 1);
          if (toRemove.innerText.trim()) {
            targetBase.innerHTML = targetBase.innerHTML.trim()
              ? `${targetBase.innerHTML} ${toRemove.innerHTML}`
              : toRemove.innerHTML;
          }
          toRemove.remove();
          clearCellSelection();
          targetBase.classList.add("active-cell");
          (window as any).__eksporflow_active_cell = targetBase;
          toast.success(`Sel berhasil digabungkan (Colspan: ${targetBase.colSpan})!`);
          return;
        }
      }
      toast.info("Klik atau blok sel di tabel yang ingin digabung terlebih dahulu.");
    };

    (window as any).__eksporflow_merge_cells = mergeSelectedCells;

    const handleCellMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const box = target.closest(
        ".doc-title-bar, .doc-box, .contract-party-card, .doc-terms-panel, .doc-bank-card, .unlk-cell, .unlk-total-bar"
      ) as HTMLElement | null;
      paperEl.querySelectorAll(".active-doc-box").forEach((el) => {
        if (el !== box) el.classList.remove("active-doc-box");
      });
      if (box) {
        box.classList.add("active-doc-box");
        (window as any).__eksporflow_active_cell = box;
      }

      const cell = target.closest("td, th") as HTMLTableCellElement | null;
      if (!cell) {
        clearCellSelection();
        if (box && box.closest(".unlk-trade-form")) {
          window.dispatchEvent(
            new CustomEvent("eksporflow:table-focus", {
              detail: { hasTable: true, table: box.closest(".unlk-trade-form"), cell: box },
            })
          );
        }
        return;
      }

      const currentTable = cell.closest("table");
      if (!currentTable) return;

      (window as any).__eksporflow_active_cell = cell;
      (window as any).__eksporflow_active_table = currentTable;
      window.dispatchEvent(
        new CustomEvent("eksporflow:table-focus", {
          detail: { hasTable: true, table: currentTable, cell },
        })
      );

      if (e.shiftKey && selectStartCell && selectStartCell.closest("table") === currentTable) {
        e.preventDefault();
        selectCellsBetween(selectStartCell, cell);
        updateFloatingMergePill();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        cell.classList.toggle("table-cell-selected");
        updateFloatingMergePill();
        return;
      }

      // Normal click: start fresh selection without forced intrusive outline
      paperEl.querySelectorAll("table.active-table").forEach((el) => el.classList.remove("active-table"));
      currentTable.classList.add("active-table");
      paperEl.querySelectorAll("td.active-cell, th.active-cell, td.table-cell-selected, th.table-cell-selected").forEach((el) => {
        el.classList.remove("active-cell", "table-cell-selected");
      });
      cell.classList.add("active-cell");

      selectStartCell = cell;
      selectStartTable = currentTable;
      isCellSelecting = true;
    };

    const handleCellMouseOver = (e: MouseEvent) => {
      if (!isCellSelecting || !selectStartCell || !selectStartTable) return;
      const target = e.target as HTMLElement;
      const cell = target.closest("td, th") as HTMLTableCellElement | null;
      if (!cell || cell.closest("table") !== selectStartTable) return;

      window.getSelection()?.removeAllRanges();
      selectCellsBetween(selectStartCell, cell);
      updateFloatingMergePill();
    };

    const handleDocumentMouseUp = () => {
      if (isCellSelecting) {
        isCellSelecting = false;
        updateFloatingMergePill();
      }
    };

    // 2. Attach Interactive Column Resizers to all table headers (isolated per table)
    const attachColResizers = () => {
      const tables = paperEl.querySelectorAll("table");
      tables.forEach((table) => {
        (table as HTMLElement).style.maxWidth = "100%";
        (table as HTMLElement).style.boxSizing = "border-box";

        const headerCells =
          table.querySelectorAll("thead th:not([colspan]), thead td:not([colspan])").length > 0
            ? table.querySelectorAll("thead th:not([colspan]), thead td:not([colspan])")
            : table.querySelectorAll("tbody tr:first-child > td, tbody tr:first-child > th");

        headerCells.forEach((th, idx) => {
          // Hanya pasang divider di antara kolom (jangan di tepi paling kanan)
          // agar total lebar tabel selalu terkunci pas dan tidak pernah jebol margin
          if (idx >= headerCells.length - 1) return;

          if (!th.querySelector(".col-resizer")) {
            const resizer = document.createElement("span");
            resizer.className = "col-resizer";
            resizer.setAttribute("contenteditable", "false");
            resizer.title = "Tarik (drag) untuk mengatur lebar kolom ini";

            let startX = 0;
            let startWidths: number[] = [];
            let startTableWidth = 0;
            let colIndex = 0;
            const MIN_COL = 30;

            // Terapkan lebar pixel langsung ke satu kolom
            const setColPixelWidth = (cellIdx: number, px: number) => {
              const head = headerCells[cellIdx] as HTMLElement | undefined;
              if (head) head.style.width = `${px}px`;
              table.querySelectorAll("tbody tr").forEach((row) => {
                const cells = Array.from(row.children) as HTMLTableCellElement[];
                if (cells[cellIdx] && (cells[cellIdx].colSpan || 1) === 1) {
                  cells[cellIdx].style.width = `${px}px`;
                }
              });
            };

            const onMouseMove = (moveEvent: MouseEvent) => {
              const dx = moveEvent.clientX - startX;
              const leftW = startWidths[colIndex];
              const rightW = startWidths[colIndex + 1];

              // KUNCI: Ubah HANYA pasangan kolom kiri & kanan garis yang ditarik.
              // Karena total lebar kedua kolom tetap konstan (newLeft + newRight = leftW + rightW),
              // SEMUA garis kolom lain (sebelah kiri maupun kanan jauh) TERKUNCI MATI dan TIDAK BERGOYANG SAMA SEKALI.
              const clampedDx = Math.max(MIN_COL - leftW, Math.min(rightW - MIN_COL, dx));
              const newLeft = leftW + clampedDx;
              const newRight = rightW - clampedDx;

              setColPixelWidth(colIndex, newLeft);
              setColPixelWidth(colIndex + 1, newRight);
            };

            const onMouseUp = () => {
              resizer.classList.remove("is-resizing");
              document.removeEventListener("mousemove", onMouseMove);
              document.removeEventListener("mouseup", onMouseUp);

              // Setelah drag selesai, konversi pixel ke persentase (%) agar tabel tetap adaptif dan responsif
              const finalWidths = Array.from(headerCells).map((c) => (c as HTMLElement).getBoundingClientRect().width);
              const totalW = (table as HTMLElement).getBoundingClientRect().width || 1;
              finalWidths.forEach((w, i) => {
                const pct = `${((w / totalW) * 100).toFixed(2)}%`;
                const head = headerCells[i] as HTMLElement | undefined;
                if (head) head.style.width = pct;
                table.querySelectorAll("tbody tr").forEach((row) => {
                  const cells = Array.from(row.children) as HTMLTableCellElement[];
                  if (cells[i] && (cells[i].colSpan || 1) === 1) {
                    cells[i].style.width = pct;
                  }
                });
              });

              if (table.classList.contains("unlk-items-table")) {
                (table as HTMLElement).style.width = "";
              } else {
                (table as HTMLElement).style.width = "100%";
              }
            };

            resizer.addEventListener("mousedown", (mdEvent: MouseEvent) => {
              mdEvent.preventDefault();
              mdEvent.stopPropagation();
              startX = mdEvent.clientX;
              colIndex = Array.prototype.indexOf.call(headerCells, th);

              // Kunci SEMUA kolom dalam pixel absolut saat drag dimulai.
              // Ini mencegah browser meredistribusi sisa persentase ke kolom-kolom lain saat digeser.
              startWidths = Array.from(headerCells).map(
                (c) => (c as HTMLElement).getBoundingClientRect().width
              );
              startTableWidth = (table as HTMLElement).getBoundingClientRect().width || 1;
              (table as HTMLElement).style.tableLayout = "fixed";
              (table as HTMLElement).style.width = `${startTableWidth}px`;
              (table as HTMLElement).style.maxWidth = "none";

              startWidths.forEach((w, i) => {
                setColPixelWidth(i, w);
              });

              resizer.classList.add("is-resizing");

              // Immediately lock THIS table & cell as active
              (window as any).__eksporflow_active_cell = th;
              (window as any).__eksporflow_active_table = table;
              paperEl.querySelectorAll("table.active-table").forEach((el) => el.classList.remove("active-table"));
              table.classList.add("active-table");
              paperEl.querySelectorAll("td.active-cell, th.active-cell").forEach((el) => el.classList.remove("active-cell"));
              th.classList.add("active-cell");
              window.dispatchEvent(
                new CustomEvent("eksporflow:table-focus", {
                  detail: { hasTable: true, table, cell: th },
                })
              );

              document.addEventListener("mousemove", onMouseMove);
              document.addEventListener("mouseup", onMouseUp);
            });

            th.appendChild(resizer);
          }
        });
      });
    };

    const handleGlobalMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest("table") && !target.closest(".doc-word-ribbon-container") && !target.closest(".floating-merge-pill")) {
        clearCellSelection();
      }
    };

    attachColResizers();
    (paperEl as HTMLElement).addEventListener("mousedown", handleCellMouseDown as EventListener);
    (paperEl as HTMLElement).addEventListener("mousemove", handleCellMouseOver as EventListener);
    document.addEventListener("mousedown", handleGlobalMouseDown);
    document.addEventListener("mouseup", handleDocumentMouseUp);

    // 3. Tab Key Navigation & Escape to Deselect inside Table Cells (Word experience)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearCellSelection();
        return;
      }
      if (e.key === "Tab") {
        const selection = window.getSelection();
        const node = selection?.anchorNode;
        const cell = (node instanceof Element ? node : node?.parentElement)?.closest("td, th") as HTMLTableCellElement | null;
        if (cell) {
          e.preventDefault();
          const row = cell.closest("tr");
          const table = cell.closest("table");
          if (!row || !table) return;

          const cellsInRow = Array.from(row.querySelectorAll("td, th"));
          const currentIndex = cellsInRow.indexOf(cell);

          if (!e.shiftKey) {
            // Next cell in row
            if (currentIndex < cellsInRow.length - 1) {
              const nextCell = cellsInRow[currentIndex + 1] as HTMLElement;
              nextCell.focus();
            } else {
              // Next row first cell
              const allRows = Array.from(table.querySelectorAll("tbody tr"));
              const currentRowIndex = allRows.indexOf(row);
              if (currentRowIndex < allRows.length - 1) {
                const nextRow = allRows[currentRowIndex + 1];
                const firstCell = nextRow.querySelector("td") as HTMLElement | null;
                firstCell?.focus();
              }
            }
          } else {
            // Shift + Tab: Previous cell
            if (currentIndex > 0) {
              const prevCell = cellsInRow[currentIndex - 1] as HTMLElement;
              prevCell.focus();
            }
          }
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      (paperEl as HTMLElement).removeEventListener("mousedown", handleCellMouseDown as EventListener);
      (paperEl as HTMLElement).removeEventListener("mousemove", handleCellMouseOver as EventListener);
      document.removeEventListener("mousedown", handleGlobalMouseDown);
      document.removeEventListener("mouseup", handleDocumentMouseUp);
      document.removeEventListener("keydown", handleKeyDown);
      const pill = document.querySelector(".floating-merge-pill");
      if (pill) pill.remove();
    };
  }, [viewMode, isEditMode, selectedDocument, shipment.contractLayout, editorKey]);

  // Bersihkan lebar hardcoded pixel pada tabel saat margin kertas atau orientasi diubah,
  // sehingga tabel selalu langsung pas 100% mengikuti batas margin baru tanpa terpotong/melebar keluar.
  useEffect(() => {
    if (viewMode !== "editor") return;
    const paperEl = document.querySelector(".paper-document");
    if (!paperEl) return;
    const tables = paperEl.querySelectorAll("table");
    tables.forEach((t) => {
      (t as HTMLElement).style.width = "100%";
      (t as HTMLElement).style.maxWidth = "100%";
      t.querySelectorAll("th, td").forEach((cell) => {
        const cellEl = cell as HTMLElement;
        if (cellEl.style.width && cellEl.style.width.endsWith("px")) {
          cellEl.style.removeProperty("width");
        }
      });
    });
  }, [
    viewMode,
    shipment.docMarginPreset,
    shipment.docMarginTop,
    shipment.docMarginBottom,
    shipment.docMarginLeft,
    shipment.docMarginRight,
    shipment.paperSize,
    shipment.documentOrientation,
    selectedDocument,
  ]);

  const documents: {
    type: DocumentType;
    label?: string;
    code: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      type: "Introduction Letter",
      label: "Surat Perkenalan",
      code: "INT",
      desc: "Surat perkenalan perusahaan, kapasitas pasokan & penawaran awal ke buyer",
      icon: <FileText size={18} />,
    },
    {
      type: "Quotation",
      code: "QUO",
      desc: "Surat penawaran harga resmi, spesifikasi & masa berlaku ke buyer",
      icon: <FileText size={18} />,
    },
    {
      type: "Proforma Invoice",
      code: "PI",
      desc: "Penawaran awal komersial, spesifikasi & rekening tujuan",
      icon: <FileText size={18} />,
    },
    {
      type: "Sales Contract",
      code: "SC",
      desc: "Kontrak resmi jual-beli ekspor (Articles 1 s/d 6)",
      icon: <FileSignature size={18} />,
    },
    {
      type: "Commercial Invoice",
      code: "CI",
      desc: "Faktur komersial penetapan pabean & bea cukai pelabuhan",
      icon: <FileCheck2 size={18} />,
    },
    {
      type: "Packing List",
      code: "PL",
      desc: "Rincian spesifikasi koli, dimensi, net & gross weight",
      icon: <ClipboardList size={18} />,
    },
    {
      type: "Shipping Instruction",
      code: "SI",
      desc: "Instruksi pengapalan resmi ke forwarder / pelayaran untuk B/L",
      icon: <Ship size={18} />,
    },
  ];

  const handleLetterheadImage = async (file?: File) => {
    if (!file) return;
    const toastId = toast.loading(`Mengekstrak kop surat & footer dari ${file.name}...`);
    try {
      const res = await extractLetterheadFromFile(file);
      if (res.sourceType === "image" || file.type.startsWith("image/")) {
        const chosenLogo = res.logoImage || res.bannerImage;
        if (chosenLogo) {
          update("letterheadImage", chosenLogo);
          update("letterheadOriginalImage", chosenLogo);
          update("letterheadMode", "standard");
        }
      } else {
        if (res.bannerImage) {
          update("letterheadBannerImage", res.bannerImage);
          update("letterheadMode", "banner");
        }
        if (res.footerImage) {
          update("letterheadFooterImage", res.footerImage);
          update("letterheadFooterEnabled", true);
        }
        if (res.fullPageImage) {
          update("letterheadFullPageBg", res.fullPageImage);
        }
        const chosenLogo = res.logoImage || res.bannerImage;
        if (chosenLogo) {
          update("letterheadImage", chosenLogo);
          update("letterheadOriginalImage", chosenLogo);
        }
      }
      if (res.companyName) {
        update("exporter", res.companyName);
        update("letterheadText", res.companyName);
      }
      if (res.address) {
        update("letterheadText", res.address);
      }
      if (res.contact) {
        update("exporterContact", res.contact);
      }
      if (res.footerText) {
        update("docFooterText", res.footerText);
      }
      toast.success(`Kop surat & footer berhasil diekstrak dari ${file.name}!`, {
        id: toastId,
        description: res.footerImage
          ? "Kop surat atas & footer grafis bawah berhasil dipasang otomatis."
          : "Identitas perusahaan & kop surat resmi berhasil dipasang.",
      });
    } catch (err) {
      toast.error(`Gagal memproses berkas ${file.name}`, {
        id: toastId,
        description: err instanceof Error ? err.message : "Format berkas tidak didukung.",
      });
    }
  };

  // Review & Verification workflow handlers
  const handleStartReviewId = () => {
    setIsReviewMenuOpen(false);
    update("previewLanguage", "Bahasa Indonesia");
    update("documentReviewed", false);
    toast.info("Mode Review Bahasa Indonesia Aktif", {
      description: "Seluruh pasal, rincian koli, dan data perbankan dialihkan ke Bahasa Indonesia untuk telaah internal tim eksportir.",
    });
  };

  const handleStartReviewEn = () => {
    setIsReviewMenuOpen(false);
    update("previewLanguage", "English");
    update("documentReviewed", false);
    toast.info("Mode Review English Aktif", {
      description: "Pratinjau naskah dokumen dalam bahasa Inggris standar perdagangan internasional.",
    });
  };

  const handleVerifyDocument = () => {
    update("documentReviewed", true);
    update("previewLanguage", "English"); // Selalu kembali ke Bahasa Inggris otomatis sesuai request user!
    toast.success("Dokumen Berhasil Diverifikasi!", {
      description: "Dokumen telah disetujui. Bahasa dokumen otomatis dikembalikan ke Bahasa Inggris resmi untuk transaksi ekspor.",
    });
  };

  const handleReopenReview = () => {
    update("documentReviewed", false);
    toast.info("Status verifikasi dibuka kembali untuk penelaahan / revisi naskah.");
  };

  const finishReview = () => {
    if (shipment.documentReviewed) {
      handleReopenReview();
    } else {
      handleVerifyDocument();
    }
  };

  const handlePrint = () => {
    setIsSettingsOpen(false);
    const scrollEl = document.querySelector(".doc-paper-workspace-scroll");
    if (scrollEl) {
      scrollEl.scrollTop = 0;
    }
    window.scrollTo(0, 0);
    printDocument();
  };

  // Kalkulasi data turunan terpadu (data contoh fallback hanya aktif di Mode Demo)
  const rawExporterName = shipment.exporter || (isDemo ? "PT. INDICO EXPORT INDONESIA" : "");
  const exporterName =
    rawExporterName.trim().toLowerCase() === "indico export indonesia"
      ? "PT. INDICO EXPORT INDONESIA"
      : rawExporterName || "—";
  const defaultAddress = isDemo
    ? "Head Office: Jl. Adiyaksa Baru No. 1B, Kec. Panakkukang, Kota Makassar, Sulawesi Selatan 90231 – Indonesia"
    : "";
  const exporterAddress =
    shipment.letterheadText &&
    shipment.letterheadText.trim().toLowerCase() !== rawExporterName.trim().toLowerCase() &&
    shipment.letterheadText.trim().toLowerCase() !== exporterName.trim().toLowerCase() &&
    shipment.letterheadText.trim() !==
      "Jl. Adiyaksa Baru No. 1B, Kec. Panakkukang, Kota Makassar, Sulawesi Selatan, Indonesia" &&
    shipment.letterheadText.length > 5
      ? shipment.letterheadText
      : defaultAddress;

  const buyerName = shipment.buyer || (isDemo ? "AL BARAKAH FOODSTUFF TRADING LLC" : "—");
  const buyerAddress =
    shipment.buyerAddress ||
    shipment.destination ||
    (isDemo ? "P.O. Box 112233, Al Ras Area, Deira, Dubai, United Arab Emirates" : "");
  const buyerCountry = shipment.buyerCountry || (isDemo ? "United Arab Emirates" : "—");
  const pol = shipment.namedPlace || (isDemo ? "Makassar New Port, South Sulawesi, Indonesia" : "—");
  const pod = shipment.destination || (isDemo ? "Jebel Ali Port, Dubai, UAE" : "—");
  const incoterm = shipment.incoterm || "FOB";
  const currency = shipment.currency || "USD";
  const productName =
    shipment.product ||
    (isDemo ? "Indonesian Organic Granulated Palm Sugar (Gula Aren Semut)" : "—");
  const hsCode = shipment.hsCode || (isDemo ? "1702.90.91" : "—");

  const isId = shipment.previewLanguage === "Bahasa Indonesia";
  const signatoryName = shipment.signatoryName || (isDemo ? "Muhajirin Fatona" : "—");
  const signatoryRole = shipment.signatoryRole || (isId ? "Direktur Ekspor" : "Export Director");
  const buyerPicName = shipment.buyerPicName || (isDemo ? "Mr. Tariq Al-Mansoor" : "");
  const buyerPicRole =
    shipment.buyerPicRole || (isDemo ? (isId ? "Direktur Pengadaan" : "Procurement Director") : "");
  const buyerPhone = shipment.buyerPhone || (isDemo ? "+971 4 223 4567" : "");
  const buyerEmail = shipment.buyerEmail || (isDemo ? "procurement@albarakahfoods.ae" : "");
  const vesselName = shipment.vesselName || shipment.bookingNumber || (isDemo ? "KMTC SHIMIZU V.2611N" : "TBA");
  const containerNumber = shipment.containerNumber || (isDemo ? "TGHU 2468135" : "TBA");
  const sealNumber = shipment.sealNumber || (isDemo ? "IDMKS998877" : "TBA");
  const poNumber = shipment.poNumber || (isDemo ? "ABF/LOI/2026/108" : "—");
  const bankName = shipment.bankName || (isDemo ? "PT. Bank Mandiri (Persero) Tbk" : "—");
  const bankAccountNo = shipment.bankAccountNo || (isDemo ? "152-00-9876543-2" : "—");
  const bankSwift = shipment.bankSwift || (isDemo ? "BMRIIDJA" : "—");
  const paymentTerms =
    shipment.paymentTerms ||
    (isId
      ? "Telegraphic Transfer (T/T) - 30% Uang Muka (DP), 70% terhadap Salinan B/L"
      : "Telegraphic Transfer (T/T) - 30% Advance Payment, 70% against Copy of B/L");

  // Konversi kuantitas koli, berat net, berat gross, dan volume CBM
  const bagsCount =
    shipment.cartonQty > 0
      ? shipment.cartonQty
      : shipment.quantity > 0 && shipment.quantity < 5000
        ? shipment.quantity
        : isDemo
          ? 900
          : 0;
  const netWeightKgs = bagsCount * 20; // 20 kg per bag
  const grossWeightKgs = bagsCount * 20.25; // 20.25 kg gross per bag
  const netWeightMT = Number((netWeightKgs / 1000).toFixed(2));
  const grossWeightMT = Number((grossWeightKgs / 1000).toFixed(3));
  const totalCBM =
    container.totalVolume > 0
      ? Number(container.totalVolume.toFixed(3))
      : isDemo
        ? 27.5
        : 0;

  const unitPricePerMT =
    shipment.unitPrice > 100
      ? shipment.unitPrice
      : shipment.unitPrice > 0
        ? Number((shipment.unitPrice * (1000 / 20)).toFixed(2))
        : isDemo
          ? 2200
          : 0;

  const totalAmount =
    pricing.active.offer > 0
      ? pricing.active.offer
      : shipment.quantity > 0 && shipment.unitPrice > 0
        ? Math.round(shipment.quantity * shipment.unitPrice)
        : Math.round(netWeightMT * unitPricePerMT);

  const amountInWords = numberToWords(totalAmount, currency, isId ? "id" : "en");

  const effectiveContractLayout: "1-page" | "2-page" =
    (typeof window !== "undefined" &&
      (new URLSearchParams(window.location.search).get("contractLayout") as "1-page" | "2-page")) ||
    shipment.contractLayout ||
    "1-page";

  const buildExportData = (): ExportDocData => {
    const calculatedLineItems = calculateDocumentItems(shipment);
    const fobScenario = pricing.scenarios.find((s) => s.term === "FOB");
    return {
      exporterName,
      exporterAddress,
      exporterPhone: "+62 812-3456-7890",
      exporterEmail: "official@indicoexport.com",
      buyerName,
      buyerAddress,
      buyerCountry,
      buyerPicName,
      buyerPicRole,
      buyerPhone,
      buyerEmail,
      signatoryName,
      signatoryRole,
      poNumber,
      bankName,
      bankAddress: shipment.bankAddress,
      bankAccountNo,
      bankSwift,
      paymentTerms,
      pol,
      pod,
      incoterm,
      currency,
      productName,
      hsCode,
      bagsCount,
      netWeightMT,
      unitPricePerMT,
      totalAmount,
      amountInWords,
      contractLayout: effectiveContractLayout,
      contractSpecialTerms: shipment.contractSpecialTerms,
      vesselName,
      blNumber: shipment.blNumber || "KMTC-MKS0091827",
      containerNo: containerNumber,
      sealNo: sealNumber,
      sellerSignatureImage: shipment.sellerSignatureImage,
      sellerSignatureDate: shipment.sellerSignatureDate,
      sellerVerificationCode: shipment.sellerVerificationCode || "IEI-DIGISIG-8849-DXB",
      buyerSignatureImage: shipment.buyerSignatureImage,
      buyerSignatureDate: shipment.buyerSignatureDate,
      buyerVerificationCode: shipment.buyerVerificationCode || "ABF-DIGISIG-1092-DXB",
      includeOfficialStamp: shipment.includeOfficialStamp,
      paperSize: shipment.paperSize || "A4",
      documentOrientation: shipment.documentOrientation || "Portrait",
      fontFamily: shipment.docEditorFontFamily || "Calibri",
      fontSize: shipment.docEditorFontSize || 11,
      lineHeight: shipment.docEditorLineHeight || 1.25,
      docMarginPreset: shipment.docMarginPreset,
      docMarginTop: shipment.docMarginTop,
      docMarginBottom: shipment.docMarginBottom,
      docMarginLeft: shipment.docMarginLeft,
      docMarginRight: shipment.docMarginRight,
      docHeaderEnabled: shipment.docHeaderEnabled,
      docHeaderText: shipment.docHeaderText,
      docFooterEnabled: shipment.docFooterEnabled,
      docFooterText: shipment.docFooterText,
      docShowPageNumber: shipment.docShowPageNumber,
      lineItems: calculatedLineItems,
      fobAmount: fobScenario?.offer || pricing.goods,
      freightAmount: shipment.freight || 0,
      insuranceAmount: shipment.insurance || 0,
      containerType: shipment.containerType || "40HC",
      packageType: shipment.packageType || "Export Carton",
    };
  };

  const handleExport = async (format: ExportFormat, overrideDoc?: DocumentType) => {
    setIsDownloadMenuOpen(false);
    const targetDoc = overrideDoc || selectedDocument;

    try {
      setIsExporting(true);
      toast.loading(`Mempersiapkan berkas .${format.toUpperCase()}...`, { id: "export-doc" });

      const exportData = buildExportData();
      const docSlug = targetDoc.toLowerCase().replace(/\s+/g, "_");
      const timestamp = new Date().toISOString().slice(0, 10);
      const baseFilename = `${docSlug}_${timestamp}`;

      if (format === "pdf") {
        const blob = exportToPdf(targetDoc, exportData, isId);
        downloadBlob(blob, `${baseFilename}.pdf`);
        toast.success("Dokumen PDF (.pdf) berhasil diunduh!", {
          id: "export-doc",
          description: `${targetDoc} tersimpan langsung sebagai file PDF.`,
        });
      } else if (format === "docx") {
        const blob = await exportToDocx(targetDoc, exportData, isId);
        downloadBlob(blob, `${baseFilename}.docx`);
        toast.success("Dokumen Word (.docx) berhasil diunduh!", {
          id: "export-doc",
          description: "Dapat langsung diedit di Microsoft Word / Google Docs.",
        });
      } else if (format === "xlsx") {
        const blob = exportToXlsx(targetDoc, exportData, isId);
        downloadBlob(blob, `${baseFilename}.xlsx`);
        toast.success("Dokumen Excel (.xlsx) berhasil diunduh!", {
          id: "export-doc",
          description: "3 sheet terstruktur: Informasi Dokumen, Finansial & Logistik.",
        });
      } else if (format === "html") {
        const blob = exportToHtml(targetDoc, exportData, isId);
        downloadBlob(blob, `${baseFilename}.html`);
        toast.success("File Web Standalone (.html) berhasil diunduh!", {
          id: "export-doc",
          description: "Dapat dibuka di browser manapun secara offline.",
        });
      } else if (format === "txt") {
        const blob = exportToTxt(targetDoc, exportData, isId);
        downloadBlob(blob, `${baseFilename}.txt`);
        toast.success("File Teks (.txt) berhasil diunduh!", {
          id: "export-doc",
          description: "Format teks rapi untuk lampiran email atau sistem ERP.",
        });
      }
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Gagal mengunduh dokumen", {
        id: "export-doc",
        description: err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSetZip = async () => {
    const docsToBundle: DocumentType[] =
      selectedTableDocs.length > 0
        ? selectedTableDocs
        : activeSetDocs.length > 0
          ? activeSetDocs.map((d) => d.type)
          : [selectedDocument];

    if (docsToBundle.length === 0) {
      toast.error("Belum ada dokumen di dalam set untuk diunduh.");
      return;
    }

    try {
      setIsExporting(true);
      toast.loading(`Mengemas ${docsToBundle.length} dokumen ke dalam arsip .ZIP...`, {
        id: "export-set-zip",
      });
      const exportData = buildExportData();
      const result = await exportDocumentSetToZip(docsToBundle, exportData, isId);
      downloadBlob(result.blob, result.filename);
      toast.success(`Arsip Set Dokumen (.zip) berhasil diunduh!`, {
        id: "export-set-zip",
        description: `${result.docCount} dokumen (${result.docCount} PDF + ${result.docCount} Word) dalam ${result.filename}`,
      });
    } catch (err) {
      console.error("ZIP export error:", err);
      toast.error("Gagal membuat arsip ZIP set dokumen", {
        id: "export-set-zip",
        description: err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Quick Preset Handlers for Letterhead Models
  const applyGeometricPreset = (styleId: string = "teal-slant") => {
    const normalized = normalizeGeometricStyle(styleId);
    trackedUpdate("letterheadLayout", "geometric");
    trackedUpdate("letterheadGeometricStyle", normalized);
    trackedUpdate("letterheadMode", "standard");
    trackedUpdate("letterheadImage", DEFAULT_INDICO_LOGO);
    const target = GEOMETRIC_STYLES.find((s) => s.id === normalized);
    if (target) {
      trackedUpdate("letterheadDividerColor", target.primaryColor);
    }
    trackedUpdate("letterheadDividerStyle", "single");
    trackedUpdate("letterheadBannerImage", "");
    trackedUpdate("letterheadFooterImage", "");
    trackedUpdate("letterheadFooterEnabled", true);
    trackedUpdate("letterheadFullPageBgEnabled", false);
    trackedUpdate("letterheadShowAddress", true);
    if (!shipment.exporter || shipment.exporter === "THYNK UNLIMITED") {
      trackedUpdate("exporter", "PT. INDICO EXPORT INDONESIA");
      trackedUpdate("letterheadText", "PT. INDICO EXPORT INDONESIA");
    }
    toast.success(`Model Geometris: ${target?.label || "Geometris"} berhasil diterapkan!`);
  };

  const applyIndicoPreset = () => {
    trackedUpdate("letterheadLayout", "left");
    trackedUpdate("letterheadMode", "standard");
    trackedUpdate("letterheadImage", DEFAULT_INDICO_LOGO);
    trackedUpdate("letterheadDividerColor", "#0f2942");
    trackedUpdate("letterheadDividerStyle", "double");
    trackedUpdate("letterheadBannerImage", "");
    trackedUpdate("letterheadFooterImage", "");
    trackedUpdate("letterheadFooterEnabled", false);
    trackedUpdate("letterheadFullPageBgEnabled", false);
    trackedUpdate("letterheadShowAddress", true);
    if (!shipment.exporter || shipment.exporter === "THYNK UNLIMITED") {
      trackedUpdate("exporter", "PT. INDICO EXPORT INDONESIA");
      trackedUpdate("letterheadText", "PT. INDICO EXPORT INDONESIA");
    }
    toast.info("Model Kop Surat Standar Garis Ganda diterapkan.");
  };

  const isTradeDoc = ["Quotation", "Proforma Invoice", "Commercial Invoice", "Packing List", "Shipping Instruction"].includes(selectedDocument);

  const handleCreatorComplete = (payload: {
    docType: DocumentType;
    previewLanguage: PreviewLanguage;
    fields: Partial<Shipment>;
    lineItem: LineItem;
  }) => {
    const entries = Object.entries(payload.fields) as [keyof Shipment, Shipment[keyof Shipment]][];
    for (const [k, v] of entries) {
      if (v !== undefined) {
        update(k, v);
      }
    }
    if (updateLineItems) {
      updateLineItems([payload.lineItem]);
    }
    const isFirstTimeCustomer = docSetTypes.length === 0 || viewMode === "empty";
    const docsToPublish =
      pendingDocsForMaster.length > 0
        ? pendingDocsForMaster
        : docSetTypes.length > 0
          ? docSetTypes
          : [payload.docType];
    addDocsToSet(docsToPublish);
    setSelectedDocument(docsToPublish[0] || payload.docType);
    setIsMasterModalOpen(false);
    const cameFromPicker = pendingDocsForMaster.length > 0;
    setPendingDocsForMaster([]);
    if (isFirstTimeCustomer) {
      setIsEditMode(true);
      update("docEditorMode", true);
      setViewMode("editor");
    } else if (cameFromPicker) {
      setViewMode("set_list");
    }
    toast.success(
      isFirstTimeCustomer
        ? `${docsToPublish.length} dokumen pertama berhasil dibuat — Mode Edit aktif!`
        : cameFromPicker
          ? `${docsToPublish.length} dokumen berhasil dibuat & disinkronkan!`
          : "Data Master berhasil diperbarui!",
      {
        description: isFirstTimeCustomer
          ? "Anda dapat langsung menyunting tata letak, kop surat, atau isi dokumen melalui editor di atas."
          : "Seluruh dokumen dalam set otomatis tersinkronisasi dengan data eksportir, buyer & komoditas.",
      }
    );
  };

  const activeSetDocs = documents.filter((d) => docSetTypes.includes(d.type));
  const masterDateLabel = formatShortDate();
  const masterSummaryText = [shipment.exporter, shipment.buyer, shipment.product]
    .filter((v) => Boolean(v && v.trim()))
    .join(" · ");

  return (
    <div className={`doc-center-root ${isEditMode ? "doc-edit-mode-active" : ""}`}>
      {/* ====================================================================
          VIEW 1 (GAMBAR 1): EMPTY STATE CUSTOMER BARU
         ==================================================================== */}
      {viewMode === "empty" && (
        <section
          className="panel no-print"
          style={{
            minHeight: 460,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: "40px 24px",
            borderRadius: 14,
            border: "1px solid #e2e8f0",
            background: "#ffffff",
          }}
        >
          <h2
            style={{
              margin: "0 0 8px",
              fontSize: 20,
              fontWeight: 700,
              color: "#0f172a",
              letterSpacing: "-0.02em",
            }}
          >
            Pilih Alur Dokumen Ekspor
          </h2>
          <p
            style={{
              margin: "0 0 28px",
              maxWidth: 480,
              fontSize: 13.5,
              color: "#64748b",
              lineHeight: 1.55,
            }}
          >
            Gunakan audit untuk memeriksa format dokumen Anda sendiri, atau buat set dokumen ekspor resmi dari awal.
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 16,
              width: "100%",
              maxWidth: 660,
              textAlign: "left",
            }}
          >
            {/* Opsi 1: Audit Dokumen (Sudah Pernah Ekspor) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 16,
                padding: 24,
                borderRadius: 14,
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
              }}
            >
              <div>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    color: "#0f172a",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 14,
                  }}
                >
                  <FileCheck2 size={20} />
                </div>
                <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                  Audit Dokumen
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: "#64748b", lineHeight: 1.55 }}>
                  Sudah pernah ekspor? Unggah dan audit semua dokumen ekspor Anda — termasuk B/L, PEB, e-SKA/COO, dan dokumen pihak ketiga.
                </p>
              </div>
              <button
                type="button"
                className="ghost-button"
                onClick={() => setIsAiScreeningOpen(true)}
                style={{
                  width: "100%",
                  justifyContent: "center",
                  padding: "10px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  borderRadius: 8,
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  color: "#0f172a",
                }}
              >
                <FileCheck2 size={15} />
                <span>Mulai Audit Dokumen</span>
              </button>
            </div>

            {/* Opsi 2: Buat Dokumen (Belum Pernah Ekspor) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 16,
                padding: 24,
                borderRadius: 14,
                border: "1px solid #bfdbfe",
                background: "#eff6ff",
              }}
            >
              <div>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: "#ffffff",
                    border: "1px solid #bfdbfe",
                    color: "#1d4ed8",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 14,
                  }}
                >
                  <FileText size={20} />
                </div>
                <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                  Buat Dokumen
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: "#475569", lineHeight: 1.55 }}>
                  Belum pernah ekspor? Buat set dokumen resmi (PI, SC, CI, PL, SI) siap pakai secara otomatis di sini.
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={openDocumentPicker}
                style={{
                  width: "100%",
                  justifyContent: "center",
                  padding: "10px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  borderRadius: 8,
                }}
              >
                <Plus size={15} />
                <span>Buat Dokumen Baru</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ====================================================================
          VIEW 4 (GAMBAR 4): DAFTAR SET DOKUMEN (CUSTOMER LAMA / SUDAH GENERATE)
         ==================================================================== */}
      {viewMode === "set_list" && (
        <div className="no-print" style={{ display: "flex", flexDirection: "column", gap: 14, paddingBottom: 48 }}>
          {/* Header Bar: Breadcrumb Left | Actions Right (Persis Gambar 4) */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setViewMode("empty")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "5px 10px",
                  borderRadius: 7,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                title="Kembali ke pilihan Audit Dokumen & Buat Dokumen"
              >
                <ArrowLeft size={14} />
                <span>Kembali</span>
              </button>
              <span style={{ fontSize: 15, fontWeight: 600, color: "#64748b" }}>Dokumen Ekspor</span>
              <ChevronRight size={15} style={{ color: "#94a3b8" }} />
              <span style={{ fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                {shipment.reference || "Set Dokumen Aktif"}
              </span>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: "#475569",
                  background: "#f1f5f9",
                  border: "1px solid #dce6f2",
                  padding: "2px 8px",
                  borderRadius: 6,
                }}
              >
                {activeSetDocs.length} Dokumen
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "7px 13px", fontSize: 12.5 }}
                onClick={() => setIsAiScreeningOpen(true)}
              >
                <FileCheck2 size={14} />
                <span>Audit Dokumen</span>
              </button>

              <button
                type="button"
                className="btn-primary"
                style={{ padding: "7px 14px", fontSize: 12.5 }}
                onClick={openDocumentPicker}
              >
                <Plus size={14} />
                <span>Tambah Dokumen</span>
              </button>

              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "7px 13px", fontSize: 12.5 }}
                disabled={isExporting}
                title={
                  selectedTableDocs.length > 0
                    ? `Unduh ${selectedTableDocs.length} dokumen terpilih dalam 1 file .ZIP (PDF + Word)`
                    : `Unduh semua ${activeSetDocs.length} dokumen dalam 1 file .ZIP (PDF + Word)`
                }
                onClick={() => {
                  void handleDownloadSetZip();
                }}
              >
                <FileDown size={14} />
                <span>
                  {isExporting
                    ? "Mengemas ZIP..."
                    : selectedTableDocs.length > 0
                      ? `Unduh Set (${selectedTableDocs.length} · ZIP)`
                      : "Unduh Set (.ZIP)"}
                </span>
              </button>

              <div style={{ position: "relative" }} ref={moreMenuRef}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: "7px 12px", fontSize: 12.5 }}
                  onClick={() => setIsMoreMenuOpen((v) => !v)}
                >
                  <span>Lainnya</span>
                  <ChevronDown size={13} />
                </button>
                {isMoreMenuOpen && (
                  <div
                    style={{
                      position: "absolute",
                      right: 0,
                      top: "calc(100% + 6px)",
                      width: 220,
                      background: "#ffffff",
                      border: "1px solid #dce6f2",
                      borderRadius: 10,
                      boxShadow: "0 12px 28px -8px rgba(15, 23, 42, 0.16)",
                      padding: 5,
                      zIndex: 40,
                      display: "flex",
                      flexDirection: "column",
                      gap: 2,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        setPendingDocsForMaster([]);
                        setIsMasterModalOpen(true);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        padding: "8px 10px",
                        border: "none",
                        background: "transparent",
                        borderRadius: 7,
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: "#0f172a",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <Edit3 size={14} style={{ color: "#2563eb" }} />
                      <span>Isi / Ubah Data Master</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        navigate("scrutiny");
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        padding: "8px 10px",
                        border: "none",
                        background: "transparent",
                        borderRadius: 7,
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: "#0f172a",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <FileSearch size={14} style={{ color: "#475569" }} />
                      <span>B/L Scrutiny OCR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        setIsSnapshotHistoryOpen(true);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        padding: "8px 10px",
                        border: "none",
                        background: "transparent",
                        borderRadius: 7,
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: "#0f172a",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <History size={14} style={{ color: "#475569" }} />
                      <span>Riwayat Snapshots ({snapshotsList.length})</span>
                    </button>
                    <div style={{ height: 1, background: "#eef2f7", margin: "4px 0" }} />
                    <button
                      type="button"
                      onClick={handleResetDocSetToNew}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        padding: "8px 10px",
                        border: "none",
                        background: "transparent",
                        borderRadius: 7,
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: "#b91c1c",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <Trash2 size={14} />
                      <span>Buat Set Baru (Kosongkan)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Clean Document Set Table Card (Persis Gambar 4) */}
          <div className="space-card-table-container" style={{ overflow: "visible" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
              <colgroup>
                <col style={{ width: "44px" }} />
                <col style={{ width: "48%" }} />
                <col style={{ width: "18%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "130px" }} />
              </colgroup>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #dce6f2" }}>
                  <th style={{ padding: "11px 0 11px 16px", textAlign: "left" }}>
                    <input
                      type="checkbox"
                      aria-label="Pilih semua dokumen"
                      checked={activeSetDocs.length > 0 && selectedTableDocs.length === activeSetDocs.length}
                      onChange={(e) =>
                        setSelectedTableDocs(e.target.checked ? activeSetDocs.map((d) => d.type) : [])
                      }
                      style={{ width: 15, height: 15, accentColor: "#2563eb", cursor: "pointer" }}
                    />
                  </th>
                  <th style={{ padding: "11px 12px", textAlign: "left", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Dokumen
                  </th>
                  <th style={{ padding: "11px 12px", textAlign: "left", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Status
                  </th>
                  <th style={{ padding: "11px 12px", textAlign: "left", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Tanggal
                  </th>
                  <th style={{ padding: "11px 16px", textAlign: "right", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* Row 1 (Pinned): Master File — Klik untuk Pop-up Isian Data Eksportir & Buyer */}
                <tr
                  onClick={() => {
                    setPendingDocsForMaster([]);
                    setIsMasterModalOpen(true);
                  }}
                  style={{
                    background: "#ffffff",
                    borderBottom: "1px solid #eef2f7",
                    cursor: "pointer",
                  }}
                >
                  <td style={{ padding: "14px 0 14px 16px" }} />
                  <td style={{ padding: "14px 12px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                      <span
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 7,
                          background: "#eff6ff",
                          border: "1px solid #bfdbfe",
                          color: "#1d4ed8",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <FileText size={15} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0f172a" }}>
                          Master File
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: "#64748b",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            marginTop: 1,
                          }}
                        >
                          {masterSummaryText || "Isi data perusahaan eksportir, buyer & komoditas"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: "14px 12px" }}>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: 5,
                        background: hasDocumentData ? "#f0fdfa" : "#fffbeb",
                        border: hasDocumentData ? "1px solid #99f6e4" : "1px solid #fde68a",
                        color: hasDocumentData ? "#0f766e" : "#b45309",
                      }}
                    >
                      {hasDocumentData ? "Tersinkron" : "Belum Lengkap"}
                    </span>
                  </td>
                  <td style={{ padding: "14px 12px", fontSize: 12.5, color: "#64748b", fontVariantNumeric: "tabular-nums" }}>
                    {masterDateLabel}
                  </td>
                  <td style={{ padding: "14px 16px", textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: "5px 11px", fontSize: 12 }}
                      onClick={() => {
                        setPendingDocsForMaster([]);
                        setIsMasterModalOpen(true);
                      }}
                    >
                      Isi Data
                    </button>
                  </td>
                </tr>

                {/* Rows 2..N: Dokumen yang Sudah Digenerate dalam Set */}
                {activeSetDocs.map((doc, idx) => {
                  const isChecked = selectedTableDocs.includes(doc.type);
                  const docDate = docSetDates[doc.type] || masterDateLabel;
                  return (
                    <tr
                      key={doc.type}
                      onClick={() => {
                        setSelectedDocument(doc.type);
                        setIsEditMode(false);
                        setViewMode("editor");
                      }}
                      style={{
                        background: "#ffffff",
                        borderBottom: idx < activeSetDocs.length - 1 ? "1px solid #eef2f7" : "none",
                        cursor: "pointer",
                      }}
                    >
                      <td
                        style={{ padding: "13px 0 13px 16px" }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${doc.type}`}
                          checked={isChecked}
                          onChange={(e) =>
                            setSelectedTableDocs((prev) =>
                              e.target.checked
                                ? [...prev, doc.type]
                                : prev.filter((item) => item !== doc.type)
                            )
                          }
                          style={{ width: 15, height: 15, accentColor: "#2563eb", cursor: "pointer" }}
                        />
                      </td>
                      <td style={{ padding: "13px 12px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                          <span
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 7,
                              background: "#ecfdf5",
                              border: "1px solid #a7f3d0",
                              color: "#059669",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            {doc.icon}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: "#047857",
                                background: "#ecfdf5",
                                border: "1px solid #a7f3d0",
                                padding: "1px 6px",
                                borderRadius: 4,
                                flexShrink: 0,
                              }}
                            >
                              {doc.code}
                            </span>
                            <span style={{ fontSize: 13.5, fontWeight: 600, color: "#0f172a" }}>
                              {doc.label || doc.type}
                            </span>
                            <span
                              style={{
                                fontSize: 11.5,
                                fontFamily: "var(--font-mono)",
                                color: "#64748b",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {getDocumentNumber(doc.type, isId)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: "13px 12px" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            fontSize: 11.5,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 5,
                            background: shipment.documentReviewed ? "#ecfdf5" : "#f1f5f9",
                            border: shipment.documentReviewed ? "1px solid #a7f3d0" : "1px solid #dce6f2",
                            color: shipment.documentReviewed ? "#047857" : "#475569",
                          }}
                        >
                          {shipment.documentReviewed ? "Terverifikasi" : "Draft"}
                        </span>
                      </td>
                      <td style={{ padding: "13px 12px", fontSize: 12.5, color: "#64748b", fontVariantNumeric: "tabular-nums" }}>
                        {docDate}
                      </td>
                      <td
                        style={{ padding: "13px 16px", textAlign: "right", position: "relative" }}
                        onClick={(e) => e.stopPropagation()}
                        data-doc-row-menu
                      >
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "5px 11px", fontSize: 12 }}
                            onClick={() => {
                              setSelectedDocument(doc.type);
                              setIsEditMode(false);
                              setViewMode("editor");
                            }}
                          >
                            Buka
                          </button>
                          <button
                            type="button"
                            aria-label={`Menu ${doc.type}`}
                            onClick={() =>
                              setOpenRowMenuDoc((prev) => (prev === doc.type ? null : doc.type))
                            }
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 7,
                              border: "1px solid #dce6f2",
                              background: "#ffffff",
                              color: "#475569",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                            }}
                          >
                            <MoreHorizontal size={14} />
                          </button>
                        </div>

                        {openRowMenuDoc === doc.type && (
                          <div
                            style={{
                              position: "absolute",
                              right: 16,
                              top: "calc(100% - 6px)",
                              width: 175,
                              background: "#ffffff",
                              border: "1px solid #dce6f2",
                              borderRadius: 9,
                              boxShadow: "0 10px 24px -6px rgba(15, 23, 42, 0.16)",
                              padding: 4,
                              zIndex: 45,
                              textAlign: "left",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuDoc(null);
                                setSelectedDocument(doc.type);
                                setIsEditMode(true);
                                setViewMode("editor");
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                width: "100%",
                                padding: "7px 9px",
                                border: "none",
                                background: "transparent",
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 500,
                                color: "#0f172a",
                                cursor: "pointer",
                              }}
                            >
                              <Edit3 size={13} style={{ color: "#2563eb" }} />
                              <span>Edit Manual</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuDoc(null);
                                void handleExport("pdf", doc.type);
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                width: "100%",
                                padding: "7px 9px",
                                border: "none",
                                background: "transparent",
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 500,
                                color: "#0f172a",
                                cursor: "pointer",
                              }}
                            >
                              <FileDown size={13} style={{ color: "#475569" }} />
                              <span>Unduh PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuDoc(null);
                                void handleExport("docx", doc.type);
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                width: "100%",
                                padding: "7px 9px",
                                border: "none",
                                background: "transparent",
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 500,
                                color: "#0f172a",
                                cursor: "pointer",
                              }}
                            >
                              <FileDown size={13} style={{ color: "#2563eb" }} />
                              <span>Unduh Word (.docx)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuDoc(null);
                                setSelectedDocument(doc.type);
                                setViewMode("editor");
                                window.setTimeout(() => {
                                  handlePrint();
                                }, 220);
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                width: "100%",
                                padding: "7px 9px",
                                border: "none",
                                background: "transparent",
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 500,
                                color: "#0f172a",
                                cursor: "pointer",
                              }}
                            >
                              <Printer size={13} style={{ color: "#475569" }} />
                              <span>Cetak Dokumen</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuDoc(null);
                                removeDocFromSet(doc.type);
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                width: "100%",
                                padding: "7px 9px",
                                border: "none",
                                background: "transparent",
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 500,
                                color: "#b91c1c",
                                cursor: "pointer",
                              }}
                            >
                              <Trash2 size={13} />
                              <span>Hapus dari Set</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          VIEW 3 (GAMBAR 3): EDITOR DOKUMEN INTERAKTIF (TULIS MANUAL / EDIT)
         ==================================================================== */}
      {viewMode === "editor" && (
        <>
          <style>{`
        @media print {
          @page {
            size: ${isLandscape ? `${paperSpec.heightMm}mm ${paperSpec.widthMm}mm` : `${paperSpec.widthMm}mm ${paperSpec.heightMm}mm`};
            margin: ${docMargins.top}mm ${docMargins.right}mm ${docMargins.bottom}mm ${docMargins.left}mm;
          }
          html,
          body,
          #root,
          .app-shell,
          .main-content,
          .page-wrap,
          .doc-center-root,
          .doc-paper-workspace-scroll,
          .doc-paper-desk {
            margin: 0 !important;
            padding: 0 !important;
            min-height: 0 !important;
            height: auto !important;
          }
          .paper-document {
            width: 100% !important;
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            box-sizing: border-box !important;
            ${isTradeDoc ? `display: flex !important; flex-direction: column !important; min-height: ${Math.max(180, (isLandscape ? paperSpec.widthMm : paperSpec.heightMm) - docMargins.top - docMargins.bottom - 6)}mm !important;` : ""}
          }
          ${isTradeDoc ? `
          html body .paper-document.doc-type-proforma-invoice,
          html body .paper-document.doc-type-commercial-invoice,
          html body .paper-document.doc-type-packing-list,
          html body .paper-document.doc-type-shipping-instruction {
            display: flex !important;
            flex-direction: column !important;
            min-height: ${Math.max(180, (isLandscape ? paperSpec.widthMm : paperSpec.heightMm) - docMargins.top - docMargins.bottom - 6)}mm !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          html body .paper-document .unlk-doc-wrapper,
          html body .paper-document .unlk-trade-form {
            flex: 1 1 auto !important;
            display: flex !important;
            flex-direction: column !important;
          }
          html body .paper-document .unlk-row-50-50,
          html body .paper-document .official-document-footer,
          html body .paper-document .paper-letterhead-wrap,
          html body .paper-document .doc-title-bar {
            flex-shrink: 0 !important;
          }
          html body .paper-document .official-document-footer {
            margin-top: 4px !important;
            margin-bottom: 0 !important;
            padding-top: 4px !important;
            padding-bottom: 0 !important;
          }
          html body .paper-document table.unlk-items-table {
            flex: 1 1 auto !important;
            height: auto !important;
          }
          html body .paper-document table.unlk-items-table thead tr,
          html body .paper-document table.unlk-items-table tfoot tr {
            height: 1px !important;
          }
          ` : ""}
          .letterhead-logo-divider {
            display: block !important;
            visibility: visible !important;
            width: 1.5px !important;
            height: 46px !important;
            border-left: 1.5px solid #cbd5e1 !important;
            margin: 0 14px 0 6px !important;
            flex-shrink: 0 !important;
            align-self: center !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .letterhead-divider-line {
            display: block !important;
            visibility: visible !important;
            width: 100% !important;
            clear: both !important;
            box-sizing: content-box !important;
            margin-top: var(--letterhead-divider-gap, 0px) !important;
            margin-bottom: 4px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document table.unlk-items-table {
            border-collapse: collapse !important;
            table-layout: fixed !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            box-sizing: border-box !important;
            border-top: 1.5px solid #64748b !important;
            border-bottom: 1.5px solid #64748b !important;
            border-left: none !important;
            border-right: none !important;
            empty-cells: show !important;
            break-inside: auto !important;
            page-break-inside: auto !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document table.unlk-items-table thead tr {
            background: transparent !important;
            background-color: transparent !important;
          }
          .paper-document table.unlk-items-table th,
          .paper-document table.unlk-items-table td,
          .paper-document table.unlk-items-table tbody td,
          .paper-document table.unlk-items-table tfoot td {
            box-sizing: border-box !important;
            border: 1.5px solid #64748b !important;
            background-color: transparent !important;
            empty-cells: show !important;
            word-break: normal !important;
            overflow-wrap: break-word !important;
            white-space: normal !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document table.unlk-items-table tr > th:first-child,
          .paper-document table.unlk-items-table tr > td:first-child,
          .paper-document table.unlk-items-table tbody tr > td:first-child,
          .paper-document table.unlk-items-table tbody tr.unlk-item-main-row > td:first-child,
          .paper-document table.unlk-items-table tbody tr.unlk-subtotal-row > td:first-child,
          .paper-document table.unlk-items-table tbody tr.unlk-subtotal-row > td.unlk-subtotal-label:first-child,
          .paper-document table.unlk-items-table tfoot tr > td:first-child,
          .paper-document table.unlk-items-table tfoot tr.unlk-subtotal-row > td:first-child,
          .paper-document table.unlk-items-table tfoot tr.unlk-subtotal-row > td.unlk-subtotal-label:first-child,
          .paper-document table.unlk-items-table tfoot tr.unlk-consignment-total-row > td:first-child {
            border-left: none !important;
          }
          .paper-document table.unlk-items-table tr > th:last-child,
          .paper-document table.unlk-items-table tr > td:last-child,
          .paper-document table.unlk-items-table tbody tr > td:last-child,
          .paper-document table.unlk-items-table tbody tr.unlk-item-main-row > td:last-child,
          .paper-document table.unlk-items-table tbody tr.unlk-subtotal-row > td:last-child,
          .paper-document table.unlk-items-table tfoot tr > td:last-child,
          .paper-document table.unlk-items-table tfoot tr.unlk-subtotal-row > td:last-child,
          .paper-document table.unlk-items-table tfoot tr.unlk-consignment-total-row > td:last-child {
            border-right: none !important;
          }
          .paper-document table.unlk-items-table th.unlk-col-no,
          .paper-document table.unlk-items-table td.unlk-col-no {
            white-space: nowrap !important;
            word-break: keep-all !important;
            overflow-wrap: normal !important;
            padding-left: 2px !important;
            padding-right: 2px !important;
          }
          .paper-document table.unlk-items-table thead th {
            font-size: ${isTradeDoc ? "8.8pt" : "9.2pt"} !important;
            font-weight: 700 !important;
            padding: ${isTradeDoc ? "5.5px 5px" : "4px 6px"} !important;
            background: transparent !important;
            background-color: transparent !important;
            color: #0f172a !important;
            empty-cells: show !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document table.unlk-items-table tbody td {
            font-size: ${isTradeDoc ? "9.2pt" : "9.5pt"} !important;
            line-height: ${isTradeDoc ? "1.3" : "1.25"} !important;
            padding: ${isTradeDoc ? "7px 7px 9px 7px" : "4px 6px"} !important;
            background: transparent !important;
            background-color: transparent !important;
            empty-cells: show !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document table.unlk-items-table tbody tr.unlk-subtotal-row td,
          .paper-document table.unlk-items-table tfoot tr.unlk-subtotal-row td {
            padding: ${isTradeDoc ? "4.5px 5.5px" : "3px 5px"} !important;
            font-size: ${isTradeDoc ? "9pt" : "9.4pt"} !important;
            height: auto !important;
            background: transparent !important;
            background-color: transparent !important;
            empty-cells: show !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document table.unlk-items-table tfoot tr.unlk-consignment-total-row {
            background: transparent !important;
            background-color: transparent !important;
          }
          .paper-document table.unlk-items-table tfoot tr.unlk-consignment-total-row td {
            background: transparent !important;
            background-color: transparent !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document table.unlk-items-table tbody tr.unlk-subtotal-row td.unlk-subtotal-label,
          .paper-document table.unlk-items-table tfoot tr.unlk-subtotal-row td.unlk-subtotal-label {
            font-size: ${isTradeDoc ? "8.8pt" : "9pt"} !important;
          }
          .unlk-total-bar {
            width: 100% !important;
            border-bottom: 1.5px solid #64748b !important;
            background: transparent !important;
            background-color: transparent !important;
            box-sizing: border-box !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .paper-document .unlk-trade-form .unlk-total-bar.unlk-total-bar-stacked {
            flex-direction: column !important;
            align-items: flex-start !important;
            justify-content: flex-start !important;
            gap: 2px !important;
            text-align: left !important;
          }
          .paper-document .unlk-trade-form .unlk-total-bar.unlk-total-bar-stacked > span:last-child {
            margin-left: 0 !important;
          }
          .paper-document table.unlk-items-table:has(+ .unlk-row-50-50) {
            border-bottom: none !important;
          }
          .paper-document table.unlk-items-table:has(+ .unlk-row-50-50) tfoot tr:last-child td,
          .paper-document table.unlk-items-table:has(+ .unlk-row-50-50) tfoot tr.unlk-subtotal-row:last-child td,
          .paper-document table.unlk-items-table:has(+ .unlk-row-50-50) tfoot tr.unlk-subtotal-row:last-child td.unlk-subtotal-label,
          .paper-document table.unlk-items-table:has(+ .unlk-row-50-50) tfoot tr.unlk-consignment-total-row:last-child td {
            border-bottom: none !important;
          }
          .paper-document table.unlk-items-table + .unlk-row-50-50 {
            border-top: 1.5px solid #64748b !important;
          }
        }
      `}</style>

      {/* 1. Editor Breadcrumb + Quick Document Switcher for Set */}
      <div
        className="no-print"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 4,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: "6px 11px", fontSize: 12.5 }}
            onClick={() => setViewMode("set_list")}
          >
            <ArrowLeft size={14} />
            <span>Daftar Dokumen</span>
          </button>
          <ChevronRight size={14} style={{ color: "#94a3b8" }} />
          <span style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a" }}>{selectedDocument}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {(activeSetDocs.length > 0 ? activeSetDocs : documents).map((doc) => {
            const isActive = selectedDocument === doc.type;
            return (
              <button
                key={doc.type}
                type="button"
                onClick={() => setSelectedDocument(doc.type)}
                title={doc.type}
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 7,
                  border: isActive ? "1px solid #1d4ed8" : "1px solid #dce6f2",
                  background: isActive ? "#1d4ed8" : "#ffffff",
                  color: isActive ? "#ffffff" : "#334155",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <span>{doc.code}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={openDocumentPicker}
            title="Tambah jenis dokumen ke set"
            style={{
              height: 30,
              padding: "0 9px",
              borderRadius: 7,
              border: "1px dashed #93c5fd",
              background: "#eff6ff",
              color: "#1d4ed8",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <Plus size={13} />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {/* 1.5 Structured Two-Tier Executive Action Bar (Header + Primary Actions | Secondary Utility Strip) */}
      <div className="doc-action-bar no-print">
        {/* Row 1: Active Document Identity & Primary Actions */}
        <div className="doc-action-header-row">
          <div className="doc-active-name-wrap">
            <h2 className="doc-active-title">{selectedDocument}</h2>
            <span className="doc-active-ref">{getDocumentNumber(selectedDocument, isId)}</span>
            <span className={`spec-badge-status ${shipment.documentReviewed ? "status-verified" : "status-draft"}`}>
              {shipment.documentReviewed ? "✓ Terverifikasi" : "Draft"}
            </span>
            {latestSnapshotForDoc && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Lock size={11} className="text-emerald-600" />
                Rev {latestSnapshotForDoc.revision} · {latestSnapshotForDoc.contentHashSha256.substring(0, 8)}
              </span>
            )}
          </div>

          <div className="doc-primary-actions">
            {/* Pop-up Isian Data Master (Eksportir, Buyer, Komoditas) */}
            <button
              type="button"
              className="doc-btn-create"
              onClick={() => {
                setPendingDocsForMaster([]);
                setIsMasterModalOpen(true);
              }}
              title="Buka pop-up isian data perusahaan eksportir, buyer & komoditas"
            >
              <Edit3 size={13.5} />
              <span>Data Master</span>
            </button>

            {/* Language Switcher (Compact) */}
            <div className="doc-review-dropdown-wrap" ref={reviewMenuRef}>
              <button
                type="button"
                className={`doc-btn-review-trigger ${isReviewMenuOpen ? "active" : ""} ${shipment.previewLanguage === "Bahasa Indonesia" ? "review-id-active" : ""}`}
                onClick={() => setIsReviewMenuOpen((prev) => !prev)}
                title="Pilih bahasa dokumen: English atau Bahasa Indonesia"
              >
                <Languages size={14} />
                <span>{shipment.previewLanguage === "Bahasa Indonesia" ? "ID" : "EN"}</span>
                <ChevronDown size={11} />
              </button>

              {isReviewMenuOpen && (
                <div className="doc-review-menu-panel" role="menu">
                  <div className="doc-review-menu-items">
                    <button
                      type="button"
                      className={`doc-review-menu-item ${shipment.previewLanguage === "English" ? "selected" : ""}`}
                      onClick={handleStartReviewEn}
                    >
                      <div className="doc-lang-flag">🇬🇧</div>
                      <div className="doc-lang-info">
                        <span className="doc-lang-name">English (Standar Ekspor)</span>
                      </div>
                      {shipment.previewLanguage === "English" && <Check size={14} className="doc-lang-check" />}
                    </button>
                    <button
                      type="button"
                      className={`doc-review-menu-item ${shipment.previewLanguage === "Bahasa Indonesia" ? "selected" : ""}`}
                      onClick={handleStartReviewId}
                    >
                      <div className="doc-lang-flag">🇮🇩</div>
                      <div className="doc-lang-info">
                        <span className="doc-lang-name">Bahasa Indonesia (Telaah)</span>
                      </div>
                      {shipment.previewLanguage === "Bahasa Indonesia" && <Check size={14} className="doc-lang-check" />}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Print PDF */}
            <button
              type="button"
              className="doc-btn-print"
              onClick={handlePrint}
              title="Cetak atau simpan PDF"
            >
              <Printer size={14} />
              <span>Cetak</span>
            </button>

            {/* Multi-Format Download Dropdown Menu (Primary Sapphire CTA) */}
            <div className="doc-download-dropdown-wrap" ref={downloadMenuRef}>
              <button
                type="button"
                className={`doc-btn-download-trigger ${isDownloadMenuOpen ? "active" : ""}`}
                onClick={() => setIsDownloadMenuOpen((prev) => !prev)}
                title="Unduh dokumen (PDF, Word, Excel, HTML, TXT)"
                disabled={isExporting}
              >
                <FileDown size={14} />
                <span>Unduh</span>
                <ChevronDown size={12} />
              </button>

              {isDownloadMenuOpen && (
                <div className="doc-download-menu-panel" role="menu">
                  <div className="doc-download-menu-header">
                    <span className="doc-download-menu-title">PILIH FORMAT FILE</span>
                    <span className="doc-download-menu-subtitle">{selectedDocument}</span>
                  </div>
                  <div className="doc-download-menu-items">
                    <button
                      type="button"
                      className="doc-download-item"
                      onClick={() => handleExport("pdf")}
                      role="menuitem"
                    >
                      <div className="doc-format-badge format-pdf">PDF</div>
                      <div className="doc-format-info">
                        <span className="doc-format-name">Dokumen PDF (.pdf)</span>
                        <span className="doc-format-desc">Standar cetak resmi vector kualitas tinggi</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className="doc-download-item"
                      onClick={() => handleExport("docx")}
                      role="menuitem"
                    >
                      <div className="doc-format-badge format-docx">DOCX</div>
                      <div className="doc-format-info">
                        <span className="doc-format-name">Microsoft Word (.docx)</span>
                        <span className="doc-format-desc">Dapat diedit untuk penyesuaian klausul kontrak</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className="doc-download-item"
                      onClick={() => handleExport("xlsx")}
                      role="menuitem"
                    >
                      <div className="doc-format-badge format-xlsx">XLSX</div>
                      <div className="doc-format-info">
                        <span className="doc-format-name">Microsoft Excel (.xlsx)</span>
                        <span className="doc-format-desc">Spreadsheet rincian barang, finansial &amp; logistik</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className="doc-download-item"
                      onClick={() => handleExport("html")}
                      role="menuitem"
                    >
                      <div className="doc-format-badge format-html">HTML</div>
                      <div className="doc-format-info">
                        <span className="doc-format-name">Web Standalone (.html)</span>
                        <span className="doc-format-desc">Tampilan web presisi buka langsung di browser</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className="doc-download-item"
                      onClick={() => handleExport("txt")}
                      role="menuitem"
                    >
                      <div className="doc-format-badge format-txt">TXT</div>
                      <div className="doc-format-info">
                        <span className="doc-format-name">Plain Text (.txt)</span>
                        <span className="doc-format-desc">Format teks rapi untuk email &amp; integrasi ERP</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Calm Grouped Utility Bar (Verification & Compliance Left | Snapshot & Settings Right) */}
        <div className="doc-action-utility-row">
          <div className="doc-utility-group">
            {shipment.documentReviewed ? (
              <button
                type="button"
                className="doc-tool-btn verify verified"
                onClick={handleReopenReview}
                title="Dokumen telah diverifikasi. Klik untuk membuka revisi."
              >
                <CheckCircle2 size={13.5} />
                <span>Terverifikasi</span>
              </button>
            ) : (
              <button
                type="button"
                className="doc-tool-btn verify"
                onClick={handleVerifyDocument}
                title="Verifikasi dokumen resmi ekspor"
              >
                <ShieldCheck size={13.5} />
                <span>Verifikasi</span>
              </button>
            )}

            <button
              type="button"
              className="doc-tool-btn"
              onClick={() => setIsAiScreeningOpen(true)}
              title="Pemeriksaan Kelengkapan & Validitas Dokumen"
            >
              <FileCheck2 size={13.5} />
              <span>Audit Dokumen</span>
            </button>

            <button
              type="button"
              className={`doc-tool-btn ${shipment.includeScannedCopyStamp ? "stamp-active" : ""}`}
              onClick={() => {
                const next = !shipment.includeScannedCopyStamp;
                trackedUpdate("includeScannedCopyStamp", next);
                toast.success(
                  next
                    ? "Cap Digital 'Scanned Copy' Diaktifkan!"
                    : "Cap Digital 'Scanned Copy' Dinonaktifkan."
                );
              }}
              title="Aktifkan cap/watermark SCANNED COPY untuk penagihan TT"
            >
              <Stamp size={13.5} />
              <span>{shipment.includeScannedCopyStamp ? "Scanned Copy ✓" : "Cap Scanned"}</span>
            </button>

            <button
              type="button"
              className="doc-tool-btn"
              onClick={() => navigate("scrutiny")}
              title="Validasi Silang OCR Dokumen Pihak Ketiga (Draft B/L)"
            >
              <FileSearch size={13.5} />
              <span>B/L Scrutiny</span>
            </button>

            <button
              type="button"
              className="doc-tool-btn"
              onClick={() => navigate("buyer_outbox")}
              title="Buka halaman Korespondensi untuk mengirim dokumen ke email buyer"
            >
              <Mail size={13.5} />
              <span>Korespondensi</span>
            </button>
          </div>

          <div className="doc-utility-group">
            <button
              type="button"
              className="doc-tool-btn"
              onClick={() => {
                if (!currentShipmentId) {
                  toast.warning("Simpan transaksi ke database terlebih dahulu untuk mengunci snapshot permanen.");
                  return;
                }
                setIsSnapshotModalOpen(true);
              }}
              title="Kunci dokumen sebagai snapshot permanen immutable (SHA-256 hash)"
            >
              <Lock size={13.5} />
              <span>Kunci Snapshot</span>
            </button>

            <button
              type="button"
              className="doc-tool-btn"
              onClick={() => setIsSnapshotHistoryOpen(true)}
              title="Lihat riwayat snapshot terkunci dan audit trail integritas"
            >
              <History size={13.5} />
              <span>Snapshots ({snapshotsList.length})</span>
            </button>

            <button
              type="button"
              className={`doc-tool-btn ${isSettingsOpen ? "active" : ""}`}
              onClick={() => setIsSettingsOpen(!isSettingsOpen)}
              title="Buka panel pengaturan data & kop surat"
            >
              <SlidersHorizontal size={13.5} />
              <span>Setelan</span>
              {isSettingsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Collapsible Settings Drawer (only rendered when toggled) */}
      {isSettingsOpen && (
        <DocumentSettings
          shipment={shipment}
          update={trackedUpdate}
          onLetterheadImage={handleLetterheadImage}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {/* 2.5 Word-like Formatting Ribbon Toolbar (Sticky on Scroll) */}
      {isWordRibbonOpen && (
        <div className="doc-sticky-ribbon-wrap no-print">
          <DocWordRibbon
            shipment={shipment}
            update={trackedUpdate}
            isEditMode={isEditMode}
            setIsEditMode={setIsEditMode}
            onOpenSignatureModal={handleOpenSignatureModal}
            onResetDocument={handleResetDocument}
            onOpenAiScreening={() => setIsAiScreeningOpen(true)}
            onOpenBusinessCardOcr={() => setIsBusinessCardOcrOpen(true)}
            onOpenCrop={() => setIsCropModalOpen(true)}
          />
        </div>
      )}

      {/* 3. Executive Desk Paper Preview */}
      <div className="doc-paper-workspace-scroll">
        <div className="doc-paper-desk">
          {/* Word-like Horizontal Ruler (Penggaris Word — tampil saat Mode Edit aktif) */}
          {isEditMode && shipment.docShowRuler !== false && (
            <WordRuler
              paperWidthMm={paperWidthMm}
              leftMarginMm={docMargins.left}
              rightMarginMm={docMargins.right}
              isLandscape={shipment.documentOrientation === "Landscape"}
              onClose={() => {
                trackedUpdate("docShowRuler", false);
                toast.info("Penggaris disembunyikan. Anda dapat menampilkannya kembali lewat tombol 'Penggaris' di toolbar atas.");
              }}
            />
          )}

        <div
          key={editorKey}
          contentEditable={isEditMode}
          suppressContentEditableWarning={true}
          onBeforeInput={() => pushEditorHistory("typing")}
          onInput={() => {
            const nextVer = (shipment.docEditorContentVersion || 0) + 1;
            update("docEditorContentVersion", nextVer);
            scheduleCanvasBridgeSave();
          }}
          onPaste={() => pushEditorHistory("paste", "Menempel teks (Paste)")}
          onCut={() => pushEditorHistory("cut", "Memotong teks (Cut)")}
          onDrop={() => pushEditorHistory("drop", "Memindahkan elemen")}
          style={{
            fontFamily: shipment.docEditorFontFamily || "Calibri",
            fontSize: `${shipment.docEditorFontSize || 10.5}pt`,
            ["--doc-font-size" as any]: `${shipment.docEditorFontSize || 10.5}pt`,
            ["--logo-scale" as any]: `${(shipment.letterheadLogoScale ?? 100) / 100}`,
            lineHeight: shipment.docEditorLineHeight || 1.35,
            textAlign: "left",
            paddingTop: `${docMargins.top}mm`,
            paddingBottom: `${docMargins.bottom}mm`,
            paddingLeft: `${docMargins.left}mm`,
            paddingRight: `${docMargins.right}mm`,
          }}
          className={`paper-document relative overflow-hidden paper-${shipment.paperSize.toLowerCase()} paper-${shipment.documentOrientation.toLowerCase()} paper-template-${shipment.documentTemplate.toLowerCase().replace(" ", "-")} doc-type-${selectedDocument.toLowerCase().replace(/\s+/g, "-")} ${selectedDocument === "Sales Contract" ? `doc-contract-mode-${effectiveContractLayout === "2-page" ? "2page" : "1page"}` : ""} ${isEditMode ? "word-editable-mode" : ""}`}
        >
          {/* Diverse Positional Geometric Decorations (Pinterest Invoice Compositions) */}
          {shipment.letterheadLayout === "geometric" && (
            <GeometricTopDecorations
              style={shipment.letterheadGeometricStyle || "teal-slant"}
              color={shipment.letterheadDividerColor || "#005f73"}
              docMargins={docMargins}
            />
          )}

          {/* Subtle Watermark Emblem in Center Background for Geometric Model */}
          {shipment.letterheadLayout === "geometric" && (
            <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0">
              <div
                className="w-64 h-64 rounded-full border-[8px] border-teal-800/10 flex items-center justify-center p-6"
                style={{
                  opacity: 0.05,
                }}
              >
                <img
                  src={DEFAULT_INDICO_LOGO}
                  alt="Watermark"
                  className="w-44 h-44 object-contain grayscale"
                />
              </div>
            </div>
          )}

          {/* Full Page Stationery Background (if active) */}
          {shipment.letterheadFullPageBg && shipment.letterheadFullPageBgEnabled && (
            <div
              className="doc-letterhead-full-page-bg pointer-events-none select-none absolute inset-0 z-0 bg-cover bg-top bg-no-repeat"
              style={{
                backgroundImage: `url(${shipment.letterheadFullPageBg})`,
                opacity: 1,
              }}
            />
          )}

          {/* Fitur 3.3: SCANNED COPY Watermark & Stempel Digital Resmi untuk Penagihan TT */}
          {shipment.includeScannedCopyStamp && (
            <div className="pointer-events-none select-none absolute inset-0 flex flex-col items-center justify-center z-30 overflow-hidden">
              <div className="transform -rotate-25 border-4 md:border-[6px] border-red-600/35 rounded-2xl px-8 md:px-14 py-4 md:py-6 text-center bg-red-500/[0.03] shadow-lg backdrop-blur-[0.5px]">
                <div className="text-[11px] md:text-xs font-bold tracking-widest text-red-600/50 uppercase border-b border-red-600/30 pb-1">
                  ★ NON-NEGOTIABLE OFFICIAL EXPORT COPY ★
                </div>
                <div className="text-4xl md:text-6xl font-black tracking-widest text-red-600/40 uppercase font-mono py-1">
                  SCANNED COPY
                </div>
                <div className="text-[10px] md:text-xs font-bold tracking-wider text-red-600/50 uppercase border-t border-red-600/30 pt-1">
                  RELEASED EXCLUSIVELY FOR TELEGRAPHIC TRANSFER (TT) FINAL PAYMENT
                </div>
              </div>
            </div>
          )}

          {/* Official Letterhead Header */}
          <OfficialLetterhead
            shipment={shipment}
            exporterName={exporterName}
            exporterAddress={exporterAddress}
            onOpenSettings={() => setIsSettingsOpen(true)}
            isId={isId}
            isEditMode={isEditMode}
            update={trackedUpdate}
            onLetterheadImage={handleLetterheadImage}
            onOpenCrop={() => setIsCropModalOpen(true)}
            docMargins={docMargins}
          />

          {/* Render Specific Document Type */}
          {selectedDocument === "Introduction Letter" && (
            <IntroductionLetterDoc
              shipment={shipment}
              exporterName={exporterName}
              buyerName={buyerName}
              buyerAddress={buyerAddress}
              buyerCountry={buyerCountry}
              buyerPicName={buyerPicName}
              buyerPicRole={buyerPicRole}
              signatoryName={signatoryName}
              signatoryRole={signatoryRole}
              paymentTerms={paymentTerms}
              pol={pol}
              pod={pod}
              incoterm={incoterm}
              currency={currency}
              productName={productName}
              hsCode={hsCode}
              bagsCount={bagsCount}
              netWeightMT={netWeightMT}
              unitPricePerMT={unitPricePerMT}
              totalAmount={totalAmount}
              isId={isId}
              onOpenSignatureModal={handleOpenSignatureModal}
            />
          )}

          {selectedDocument === "Quotation" && (
            <QuotationOffersheetDoc
              shipment={shipment}
              exporterName={exporterName}
              buyerName={buyerName}
              buyerAddress={buyerAddress}
              buyerCountry={buyerCountry}
              buyerPicName={buyerPicName}
              buyerPicRole={buyerPicRole}
              signatoryName={signatoryName}
              signatoryRole={signatoryRole}
              paymentTerms={paymentTerms}
              pol={pol}
              pod={pod}
              incoterm={incoterm}
              currency={currency}
              productName={productName}
              hsCode={hsCode}
              bagsCount={bagsCount}
              netWeightMT={netWeightMT}
              totalAmount={totalAmount}
              pricing={pricing}
              isId={isId}
              onOpenSignatureModal={handleOpenSignatureModal}
            />
          )}

          {selectedDocument === "Proforma Invoice" && (
            <ProformaInvoiceDoc
              shipment={shipment}
              exporterName={exporterName}
              buyerName={buyerName}
              buyerAddress={buyerAddress}
              buyerCountry={buyerCountry}
              buyerPicName={buyerPicName}
              buyerPicRole={buyerPicRole}
              buyerPhone={buyerPhone}
              buyerEmail={buyerEmail}
              signatoryName={signatoryName}
              signatoryRole={signatoryRole}
              poNumber={poNumber}
              bankName={bankName}
              bankAccountNo={bankAccountNo}
              bankSwift={bankSwift}
              paymentTerms={paymentTerms}
              pol={pol}
              pod={pod}
              incoterm={incoterm}
              currency={currency}
              productName={productName}
              hsCode={hsCode}
              bagsCount={bagsCount}
              netWeightMT={netWeightMT}
              unitPricePerMT={unitPricePerMT}
              totalAmount={totalAmount}
              amountInWords={amountInWords}
              isId={isId}
              onOpenSignatureModal={handleOpenSignatureModal}
              update={trackedUpdate}
            />
          )}

          {selectedDocument === "Sales Contract" && (
            <SalesContractDoc
              shipment={shipment}
              contractLayout={effectiveContractLayout}
              exporterName={exporterName}
              exporterAddress={exporterAddress}
              buyerName={buyerName}
              buyerAddress={buyerAddress}
              buyerCountry={buyerCountry}
              buyerPicName={buyerPicName}
              buyerPicRole={buyerPicRole}
              buyerPhone={buyerPhone}
              buyerEmail={buyerEmail}
              signatoryName={signatoryName}
              signatoryRole={signatoryRole}
              poNumber={poNumber}
              bankName={bankName}
              bankAccountNo={bankAccountNo}
              bankSwift={bankSwift}
              paymentTerms={paymentTerms}
              pol={pol}
              pod={pod}
              incoterm={incoterm}
              currency={currency}
              productName={productName}
              hsCode={hsCode}
              bagsCount={bagsCount}
              netWeightMT={netWeightMT}
              unitPricePerMT={unitPricePerMT}
              totalAmount={totalAmount}
              amountInWords={amountInWords}
              contractSpecialTerms={shipment.contractSpecialTerms}
              isId={isId}
              onOpenSignatureModal={handleOpenSignatureModal}
              update={trackedUpdate}
            />
          )}

          {selectedDocument === "Commercial Invoice" && (
            <CommercialInvoiceDoc
              shipment={shipment}
              exporterName={exporterName}
              buyerName={buyerName}
              buyerAddress={buyerAddress}
              buyerCountry={buyerCountry}
              buyerPicName={buyerPicName}
              buyerPhone={buyerPhone}
              buyerEmail={buyerEmail}
              signatoryName={signatoryName}
              signatoryRole={signatoryRole}
              vesselName={vesselName}
              containerNumber={containerNumber}
              sealNumber={sealNumber}
              poNumber={poNumber}
              bankName={bankName}
              bankAccountNo={bankAccountNo}
              bankSwift={bankSwift}
              paymentTerms={paymentTerms}
              pol={pol}
              pod={pod}
              incoterm={incoterm}
              currency={currency}
              productName={productName}
              hsCode={hsCode}
              bagsCount={bagsCount}
              netWeightKgs={netWeightKgs}
              grossWeightKgs={grossWeightKgs}
              netWeightMT={netWeightMT}
              unitPricePerMT={unitPricePerMT}
              totalAmount={totalAmount}
              amountInWords={amountInWords}
              isId={isId}
              onOpenSignatureModal={handleOpenSignatureModal}
              update={trackedUpdate}
            />
          )}

          {selectedDocument === "Packing List" && (
            <PackingListDoc
              shipment={shipment}
              exporterName={exporterName}
              buyerName={buyerName}
              buyerAddress={buyerAddress}
              buyerCountry={buyerCountry}
              buyerPicName={buyerPicName}
              buyerPhone={buyerPhone}
              buyerEmail={buyerEmail}
              signatoryName={signatoryName}
              signatoryRole={signatoryRole}
              vesselName={vesselName}
              containerNumber={containerNumber}
              sealNumber={sealNumber}
              poNumber={poNumber}
              pol={pol}
              pod={pod}
              productName={productName}
              hsCode={hsCode}
              bagsCount={bagsCount}
              netWeightKgs={netWeightKgs}
              grossWeightKgs={grossWeightKgs}
              netWeightMT={netWeightMT}
              grossWeightMT={grossWeightMT}
              totalCBM={totalCBM}
              isId={isId}
              onOpenSignatureModal={handleOpenSignatureModal}
              update={trackedUpdate}
            />
          )}

          {(selectedDocument === "Shipping Instruction" ||
            selectedDocument === "Bill of Lading") && (
            <ShippingInstructionDoc
              shipment={shipment}
              exporterName={exporterName}
              exporterAddress={exporterAddress}
              buyerName={buyerName}
              buyerAddress={buyerAddress}
              buyerCountry={buyerCountry}
              buyerPicName={buyerPicName}
              buyerPhone={buyerPhone}
              buyerEmail={buyerEmail}
              signatoryName={signatoryName}
              signatoryRole={signatoryRole}
              vesselName={vesselName}
              containerNumber={containerNumber}
              sealNumber={sealNumber}
              poNumber={poNumber}
              pol={pol}
              pod={pod}
              incoterm={incoterm}
              productName={productName}
              hsCode={hsCode}
              bagsCount={bagsCount}
              netWeightKgs={netWeightKgs}
              grossWeightKgs={grossWeightKgs}
              totalCBM={totalCBM}
              isId={isId}
              onOpenSignatureModal={handleOpenSignatureModal}
              update={trackedUpdate}
            />
          )}

          {/* Document Shapes Layer (MS Word Style: Text Box, Rounded, Pill, Callout, Banner) */}
          {shipment.docShapes && shipment.docShapes.length > 0 && (
            <div className="doc-shapes-layer my-2 flex flex-col gap-2 relative z-20">
              {shipment.docShapes.map((shape) => (
                <DocumentShapeItem
                  key={shape.id}
                  shape={shape}
                  isEditMode={isEditMode}
                  isSelected={selectedShapeId === shape.id}
                  onSelect={() => {
                    setSelectedShapeId(shape.id);
                    window.dispatchEvent(new CustomEvent("eksporflow:shape-focus", { detail: { hasLine: false, hasShape: true, shapeId: shape.id } }));
                  }}
                  onUpdateText={(text) => {
                    const currentShapes = shipment.docShapes || [];
                    const next = currentShapes.map((s) => (s.id === shape.id ? { ...s, text } : s));
                    trackedUpdate("docShapes", next);
                  }}
                  onDelete={() => {
                    const currentShapes = shipment.docShapes || [];
                    const next = currentShapes.filter((s) => s.id !== shape.id);
                    trackedUpdate("docShapes", next);
                    setSelectedShapeId(null);
                    window.dispatchEvent(new CustomEvent("eksporflow:shape-focus", { detail: { hasShape: false } }));
                  }}
                  onUpdatePosition={(x, y) => {
                    const currentShapes = shipment.docShapes || [];
                    const next = currentShapes.map((s) => (s.id === shape.id ? { ...s, x, y } : s));
                    trackedUpdate("docShapes", next);
                  }}
                  onUpdateSize={(width, height) => {
                    const currentShapes = shipment.docShapes || [];
                    const next = currentShapes.map((s) => (s.id === shape.id ? { ...s, width, height } : s));
                    trackedUpdate("docShapes", next);
                  }}
                />
              ))}
            </div>
          )}

          {/* Official Letterhead Footer / Kop Surat Bawah Grafis & Disclaimer */}
          <OfficialFooter
            shipment={shipment}
            isEditMode={isEditMode}
            update={trackedUpdate}
            docMargins={docMargins}
          />
        </div>
        </div>
      </div>

      {/* Digital Signature & Official E-Seal Modal */}
      <DigitalSignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        shipment={shipment}
        update={update}
        initialParty={signatureParty}
      />

      {/* AI Advisor Document Screening & Typo Detection Modal */}
      <DocumentAiScreeningModal
        isOpen={isAiScreeningOpen}
        onClose={() => setIsAiScreeningOpen(false)}
        shipment={shipment}
        update={update}
        selectedDocument={selectedDocument}
        isId={isId}
        onOpenMasterData={() => {
          setIsAiScreeningOpen(false);
          setIsMasterModalOpen(true);
        }}
        onEnableEditMode={() => {
          setIsAiScreeningOpen(false);
          setIsEditMode(true);
          toast.info("Mode Edit diaktifkan. Anda dapat mengedit naskah dokumen secara langsung.");
        }}
      />

      {/* Business Card OCR Scanner Modal */}
      <BusinessCardOcrModal
        isOpen={isBusinessCardOcrOpen}
        onClose={() => setIsBusinessCardOcrOpen(false)}
        shipment={shipment}
        update={update}
      />

      {/* Interactive Logo Crop / Pangkas Modal */}
      <LogoCropModal
        isOpen={isCropModalOpen}
        onClose={() => setIsCropModalOpen(false)}
        shipment={shipment}
        update={trackedUpdate}
      />

      {/* Fitur V2 Tahap 3: Snapshot Finalize & Immutable Audit Modals */}
      <SnapshotFinalizeModal
        isOpen={isSnapshotModalOpen}
        onClose={() => setIsSnapshotModalOpen(false)}
        shipment={shipment}
        selectedDocument={selectedDocument}
        isId={isId}
        currentShipmentId={currentShipmentId}
        onFinalize={(notes) => {
          if (!currentShipmentId) return;
          createSnapshotMutation.mutate({
            shipmentId: currentShipmentId,
            documentType: selectedDocument,
            overrideReason: notes || undefined,
          });
        }}
        isPending={createSnapshotMutation.isPending}
      />

      <SnapshotHistoryModal
        isOpen={isSnapshotHistoryOpen}
        onClose={() => setIsSnapshotHistoryOpen(false)}
        snapshots={snapshotsList}
        isLoading={snapshotsQuery.isLoading}
        selectedDocument={selectedDocument}
      />
        </>
      )}

      {/* ====================================================================
          MODAL A (GAMBAR 2): POP-UP PILIH SET DOKUMEN (CHECKLIST)
         ==================================================================== */}
      {isDocPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pilih Set Dokumen"
          onClick={() => setIsDocPickerOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.48)",
            backdropFilter: "blur(2px)",
            zIndex: 90,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#ffffff",
              borderRadius: 14,
              border: "1px solid #dce6f2",
              boxShadow: "0 24px 48px -12px rgba(15, 23, 42, 0.25)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {/* Header Modal */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "16px 20px",
                borderBottom: "1px solid #eef2f7",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                  Pilih Set Dokumen
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748b" }}>
                  Centang dokumen ekspor yang ingin Anda buat atau tambahkan.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setIsDocPickerOpen(false)}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 7,
                  border: "1px solid #e2e8f0",
                  background: "#ffffff",
                  color: "#64748b",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Sub-header: ALL + Pilih Semua */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 20px 6px",
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", letterSpacing: "0.05em" }}>
                SEMUA DOKUMEN ({documents.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setPickerSelection(
                    pickerSelection.length === ALL_DOC_TYPES.length ? [] : [...ALL_DOC_TYPES]
                  )
                }
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#2563eb",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                {pickerSelection.length === ALL_DOC_TYPES.length ? "Hapus Semua" : "Pilih Semua"}
              </button>
            </div>

            {/* Checklist 5 Dokumen */}
            <div
              style={{
                padding: "4px 12px 12px",
                maxHeight: 420,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 2,
              }}
            >
              {documents.map((doc) => {
                const checked = pickerSelection.includes(doc.type);
                const alreadyInSet = docSetTypes.includes(doc.type);
                return (
                  <label
                    key={doc.type}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "10px 10px",
                      borderRadius: 9,
                      background: checked ? "#eff6ff" : "transparent",
                      cursor: "pointer",
                      transition: "background 0.12s ease",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePickerDoc(doc.type)}
                      style={{ width: 16, height: 16, accentColor: "#2563eb", cursor: "pointer", flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 600, color: "#0f172a" }}>
                          {doc.type}
                        </span>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: checked ? "#1d4ed8" : "#64748b",
                            background: checked ? "#dbeafe" : "#f1f5f9",
                            padding: "1px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {doc.code}
                        </span>
                        {alreadyInSet && (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 600,
                              color: "#047857",
                              background: "#ecfdf5",
                              padding: "1px 6px",
                              borderRadius: 4,
                            }}
                          >
                            Sudah ada
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 1 }}>
                        {doc.desc}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Footer Modal: 2 Pilihan Aksi (Tulis Manual vs Pop-up Isi Data) */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "14px 20px",
                borderTop: "1px solid #eef2f7",
                background: "#f8fafc",
              }}
            >
              <button
                type="button"
                className="btn-secondary"
                disabled={pickerSelection.length === 0}
                onClick={handleManualWriteFromPicker}
                style={{
                  flex: 1,
                  justifyContent: "center",
                  padding: "9px 12px",
                  fontSize: 12.5,
                  opacity: pickerSelection.length === 0 ? 0.5 : 1,
                }}
              >
                <Edit3 size={14} />
                <span>Tulis Manual</span>
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={pickerSelection.length === 0}
                onClick={handleOpenMasterPopupFromPicker}
                style={{
                  flex: 1.25,
                  justifyContent: "center",
                  padding: "9px 14px",
                  fontSize: 12.5,
                  opacity: pickerSelection.length === 0 ? 0.5 : 1,
                }}
              >
                <FileText size={14} />
                <span>
                  Isi Data ({pickerSelection.length} Dokumen)
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL B: POP-UP ISIAN DATA PERUSAHAAN EKSPORTIR, BUYER & KOMODITAS
         ==================================================================== */}
      {isMasterModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Isi Data Master Dokumen Ekspor"
          onClick={() => setIsMasterModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.52)",
            backdropFilter: "blur(2px)",
            zIndex: 95,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 820,
              maxHeight: "90vh",
              overflowY: "auto",
              borderRadius: 14,
              boxShadow: "0 24px 56px -12px rgba(15, 23, 42, 0.3)",
            }}
          >
            <ExportDocCreator
              shipment={shipment}
              selectedDocument={pendingDocsForMaster[0] || selectedDocument}
              initialMode="wizard"
              isModal={true}
              selectedDocsCount={pendingDocsForMaster.length}
              canCancel={true}
              onCancel={() => setIsMasterModalOpen(false)}
              onComplete={handleCreatorComplete}
            />
          </div>
        </div>
      )}

      {/* Modals Global yang Bisa Dipanggil dari Set List maupun Editor */}
      {viewMode !== "editor" && (
        <>
          <DocumentAiScreeningModal
            isOpen={isAiScreeningOpen}
            onClose={() => setIsAiScreeningOpen(false)}
            shipment={shipment}
            update={update}
            selectedDocument={selectedDocument}
            isId={isId}
            requireUploadFirst={viewMode === "empty"}
            onOpenMasterData={() => {
              setIsAiScreeningOpen(false);
              setIsMasterModalOpen(true);
            }}
          />
          <SnapshotHistoryModal
            isOpen={isSnapshotHistoryOpen}
            onClose={() => setIsSnapshotHistoryOpen(false)}
            snapshots={snapshotsList}
            isLoading={snapshotsQuery.isLoading}
            selectedDocument={selectedDocument}
          />
        </>
      )}
    </div>
  );
}

// --------------------------------------------------------------------------
// Word-like Horizontal Ruler Component (Penggaris Word)
// --------------------------------------------------------------------------
function WordRuler({
  paperWidthMm,
  leftMarginMm,
  rightMarginMm,
  isLandscape = false,
}: {
  paperWidthMm: number;
  leftMarginMm: number;
  rightMarginMm: number;
  isLandscape?: boolean;
  onClose?: () => void;
}) {
  const printableMm = Math.max(10, paperWidthMm - leftMarginMm - rightMarginMm);
  const printableCm = Math.max(5, Math.round(printableMm / 10));

  return (
    <div
      className="doc-word-ruler-container no-print"
      style={{ maxWidth: isLandscape ? "1100px" : "820px" }}
      title={`Margin Kiri: ${(leftMarginMm / 10).toFixed(2)} cm · Area Cetak: ${(printableMm / 10).toFixed(2)} cm · Margin Kanan: ${(rightMarginMm / 10).toFixed(2)} cm`}
    >
      <div className="doc-ruler-track">
        {/* Left Margin Gray Zone */}
        <div
          className="doc-ruler-margin-zone left"
          style={{ width: `${(leftMarginMm / paperWidthMm) * 100}%` }}
          title={`Margin Kiri: ${(leftMarginMm / 10).toFixed(2)} cm`}
        >
          <span className="doc-ruler-marker-triangle marker-left" aria-hidden="true">
            <svg width="8" height="7" viewBox="0 0 8 7" fill="none">
              <path d="M1 1H7L4 6L1 1Z" fill="currentColor" />
            </svg>
          </span>
        </div>

        {/* Printable White Zone */}
        <div
          className="doc-ruler-printable-zone"
          style={{ width: `${(printableMm / paperWidthMm) * 100}%` }}
        >
          <div className="doc-ruler-ticks">
            {Array.from({ length: printableCm }).map((_, i) => (
              <div key={i} className="doc-ruler-cm-mark">
                <span className="doc-ruler-half-tick" />
                <span className="doc-ruler-cm-number">{i + 1}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Margin Gray Zone */}
        <div
          className="doc-ruler-margin-zone right"
          style={{ width: `${(rightMarginMm / paperWidthMm) * 100}%` }}
          title={`Margin Kanan: ${(rightMarginMm / 10).toFixed(2)} cm`}
        >
          <span className="doc-ruler-marker-triangle marker-right" aria-hidden="true">
            <svg width="8" height="7" viewBox="0 0 8 7" fill="none">
              <path d="M4 1L7 6H1L4 1Z" fill="currentColor" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// Official Letterhead Component & Line Styles
// --------------------------------------------------------------------------
const LINE_STYLES = [
  {
    id: "double" as const,
    label: "Garis Ganda Resmi",
    preview: (color: string) => (
      <div style={{ display: "flex", flexDirection: "column", gap: "2px", width: "100%" }}>
        <div style={{ height: "2.5px", background: color }} />
        <div style={{ height: "1px", background: color }} />
      </div>
    ),
  },
  {
    id: "thick-thin" as const,
    label: "Tebal-Tipis Dinas",
    preview: (color: string) => (
      <div style={{ display: "flex", flexDirection: "column", gap: "2px", width: "100%" }}>
        <div style={{ height: "3.5px", background: color }} />
        <div style={{ height: "1px", background: color }} />
      </div>
    ),
  },
  {
    id: "thin-thick" as const,
    label: "Tipis-Tebal Modern",
    preview: (color: string) => (
      <div style={{ display: "flex", flexDirection: "column", gap: "2px", width: "100%" }}>
        <div style={{ height: "1px", background: color }} />
        <div style={{ height: "3px", background: color }} />
      </div>
    ),
  },
  {
    id: "single" as const,
    label: "Garis Tunggal Solid",
    preview: (color: string) => (
      <div style={{ height: "2px", background: color, width: "100%" }} />
    ),
  },
  {
    id: "thin" as const,
    label: "Garis Tunggal Halus",
    preview: (color: string) => (
      <div style={{ height: "1px", background: color, width: "100%" }} />
    ),
  },
  {
    id: "bold" as const,
    label: "Garis Tunggal Tebal",
    preview: (color: string) => (
      <div style={{ height: "3.5px", background: color, width: "100%" }} />
    ),
  },
  {
    id: "accent-gradient" as const,
    label: "Aksen Gradasi Modern",
    preview: (color: string) => (
      <div style={{ height: "3px", background: `linear-gradient(90deg, ${color} 0%, ${color} 65%, transparent 100%)`, width: "100%", borderRadius: "2px" }} />
    ),
  },
  {
    id: "dashed" as const,
    label: "Garis Putus-Putus",
    preview: (color: string) => (
      <div style={{ borderBottom: `2px dashed ${color}`, width: "100%", height: "0px" }} />
    ),
  },
  {
    id: "dotted" as const,
    label: "Garis Titik-Titik",
    preview: (color: string) => (
      <div style={{ borderBottom: `2.5px dotted ${color}`, width: "100%", height: "0px" }} />
    ),
  },
  {
    id: "none" as const,
    label: "Tanpa Garis (Polos)",
    preview: () => (
      <div style={{ fontSize: "10px", color: "#94a3b8", fontStyle: "italic", textAlign: "center" }}>Tanpa garis</div>
    ),
  },
];

const LINE_STYLE_LABELS: Record<string, string> = {
  double: "Ganda Resmi",
  "thick-thin": "Tebal-Tipis",
  "thin-thick": "Tipis-Tebal",
  single: "Tunggal",
  solid: "Tunggal",
  thin: "Halus",
  bold: "Tebal",
  "accent-gradient": "Gradasi",
  dashed: "Putus-putus",
  dotted: "Titik-titik",
  none: "Tanpa Garis",
};

const DIVIDER_COLORS = [
  { color: "#0f2942", label: "Navy Eksekutif" },
  { color: "#000000", label: "Hitam Pekat" },
  { color: "#1e40af", label: "Biru Royal" },
  { color: "#334155", label: "Abu Slate" },
  { color: "#065f46", label: "Hijau Emerald" },
  { color: "#b45309", label: "Emas / Amber" },
  { color: "#991b1b", label: "Merah Marun" },
];

function OfficialLetterhead({
  shipment,
  exporterName,
  exporterAddress,
  onOpenSettings,
  isId = false,
  isEditMode = false,
  update,
  onLetterheadImage,
  onOpenCrop,
  docMargins,
}: {
  shipment: Shipment;
  exporterName: string;
  exporterAddress: string;
  onOpenSettings: () => void;
  isId?: boolean;
  isEditMode?: boolean;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  onLetterheadImage?: (file?: File) => void;
  onOpenCrop?: () => void;
  docMargins?: { top: number; bottom: number; left: number; right: number };
}) {
  const [isSelected, setIsSelected] = useState(false);
  const [selectedLineGapPx, setSelectedLineGapPx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [dragScale, setDragScale] = useState<number | null>(null);
  const [dragShift, setDragShift] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragMoveOffset, setDragMoveOffset] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);
  const dividerRef = useRef<HTMLDivElement | null>(null);
  const [isDividerSelected, setIsDividerSelected] = useState(false);
  const [showDividerMenu, setShowDividerMenu] = useState(false);
  const [isDraggingDividerHeight, setIsDraggingDividerHeight] = useState(false);
  const [isDraggingDividerMove, setIsDraggingDividerMove] = useState(false);
  const [dividerDragHeight, setDividerDragHeight] = useState<number | null>(null);
  const [dividerDragOffset, setDividerDragOffset] = useState<{ x: number; y: number } | null>(null);

  const doubleRuleRef = useRef<HTMLDivElement | null>(null);
  const [isDoubleRuleSelected, setIsDoubleRuleSelected] = useState(false);
  const [showDoubleRuleMenu, setShowDoubleRuleMenu] = useState(false);



  const effectiveLogoImage =
    shipment.letterheadImage ||
    (exporterName.toLowerCase().includes("indico") ? DEFAULT_INDICO_LOGO : "");

  const rawScale = dragScale !== null ? dragScale : (shipment.letterheadLogoScale ?? 100);
  const activeScale = isNaN(rawScale) || rawScale < 30 ? 100 : Math.min(300, rawScale);
  const baseLogoHeight = 50;
  const scaledHeight = Math.max(34, Math.round(baseLogoHeight * (activeScale / 100)));

  const wrapMode = shipment.letterheadLogoWrap || "inline";
  const alignMode = shipment.letterheadLogoAlign || "left";
  const posPreset = shipment.letterheadLogoPositionPreset || "inline";
  const logoOpacity = (shipment.letterheadLogoOpacity ?? 100) / 100;
  const logoRotate = shipment.letterheadLogoRotate || 0;
  const flipH = shipment.letterheadLogoFlipH ? -1 : 1;
  const flipV = shipment.letterheadLogoFlipV ? -1 : 1;
  const logoBorder = shipment.letterheadLogoBorder || "none";
  const logoShadow = shipment.letterheadLogoShadow ?? false;

  const letterheadMode = (shipment.letterheadMode as string) || "standard";
  const bannerHeight = shipment.letterheadBannerHeight ?? 110;
  const lineSpacing = shipment.letterheadSpacing !== undefined ? shipment.letterheadSpacing : 1;
  const kopLineHeight = lineSpacing === 0 ? 1.05 : Number((1.06 + lineSpacing * 0.04).toFixed(2));
  const dividerGap = shipment.letterheadDividerGap !== undefined ? shipment.letterheadDividerGap : 0;
  const dividerStyle = shipment.letterheadDividerStyle || "double";
  const showAddressInHeader = shipment.letterheadShowAddress !== false;

  const logoDividerWidth = shipment.letterheadLogoDividerWidth ?? 1.5;
  const logoDividerColor = shipment.letterheadLogoDividerColor || "#cbd5e1";
  const logoDividerHeight = dividerDragHeight !== null ? dividerDragHeight : (shipment.letterheadLogoDividerHeight ?? (showAddressInHeader ? 48 : 40));
  const logoDividerStyle = shipment.letterheadLogoDividerStyle || "solid";
  const logoDividerMarginLeft = shipment.letterheadLogoDividerMarginLeft ?? 8;
  const logoDividerMarginRight = shipment.letterheadLogoDividerMarginRight ?? 8;
  const logoDividerOffsetX = dividerDragOffset ? dividerDragOffset.x : (shipment.letterheadLogoDividerOffsetX ?? 0);
  const logoDividerOffsetY = dividerDragOffset ? dividerDragOffset.y : (shipment.letterheadLogoDividerOffsetY ?? 0);
  const logoDividerVisible = shipment.letterheadLogoDividerVisible !== false;
  const dividerColor = shipment.letterheadDividerColor || "#0f2942";
  const layoutMode = shipment.letterheadLayout || "left";
  const rawExporterContact = shipment.exporterContact || "";
  const exporterContact =
    !rawExporterContact ||
    rawExporterContact.trim() === "Telp: +62 812 3456 7890 · Email: official@indicoexport.com"
      ? "Tel: +62 812-3456-7890  |  Email: official@indicoexport.com  |  Web: www.indicoexport.com"
      : rawExporterContact;

  // Parse structured address label & body for executive corporate header
  const addressMatch = exporterAddress.match(/^(Head Office|Kantor Pusat|Office|Alamat)\s*:\s*(.+)$/i);
  const addressLabel = addressMatch ? addressMatch[1].toUpperCase() : "HEAD OFFICE";
  const addressBody = addressMatch ? addressMatch[2].trim() : exporterAddress;

  // Parse structured contact pillars (Tel, Email, Web)
  const telMatch = exporterContact.match(/(?:Telp?|Phone|HP|WA)\s*:\s*([^|·•\n]+)/i);
  const emailMatch = exporterContact.match(/(?:Email|E-mail|Mail)\s*:\s*([^|·•\n]+)/i);
  const webMatch = exporterContact.match(/(?:Web|Website|Site)\s*:\s*([^|·•\n]+)/i);
  const telVal = telMatch ? telMatch[1].trim() : "+62 812-3456-7890";
  const emailVal = emailMatch ? emailMatch[1].trim() : "official@indicoexport.com";
  const webVal = webMatch ? webMatch[1].trim() : "www.indicoexport.com";

  const updateContactPart = (part: "tel" | "email" | "web", newVal: string) => {
    if (!update) return;
    const clean = newVal.trim();
    if (!clean) return;
    const nextTel = part === "tel" ? clean : telVal;
    const nextEmail = part === "email" ? clean : emailVal;
    const nextWeb = part === "web" ? clean : webVal;
    update("exporterContact", `Tel: ${nextTel}  |  Email: ${nextEmail}  |  Web: ${nextWeb}`);
  };

  const defaultTagline = "EXPORTER & SUPPLIER OF INDONESIAN AGRICULTURAL & COCONUT COMMODITIES";
  const [customTagline, setCustomTagline] = useState<string | null>(null);
  const exporterTagline = customTagline !== null ? customTagline : defaultTagline;

  const rawX = dragMoveOffset ? dragMoveOffset.x : (shipment.letterheadLogoX || 0);
  const rawY = dragMoveOffset ? dragMoveOffset.y : (shipment.letterheadLogoY || 0);
  const currentX = Math.max(-10, Math.min(260, isNaN(rawX) ? 0 : rawX));
  const currentY = Math.max(-10, Math.min(80, isNaN(rawY) ? 0 : rawY));

  // Notify Ribbon of Image Focus / Deselection & Handle Click Outside
  useEffect(() => {
    if (!isSelected) {
      window.dispatchEvent(new CustomEvent("eksporflow:image-focus", { detail: { hasImage: false } }));
      return;
    }
    window.dispatchEvent(new CustomEvent("eksporflow:image-focus", { detail: { hasImage: true } }));
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(".doc-word-ribbon-container")) return;
      if (containerRef.current && !containerRef.current.contains(target)) {
        setIsSelected(false);
        setShowLayoutMenu(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    return () => window.removeEventListener("mousedown", handleClickOutside);
  }, [isSelected]);


  // Keyboard shortcut: Delete or Backspace key to remove logo when selected
  useEffect(() => {
    if (!isSelected || !isEditMode || !update) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        const target = e.target as HTMLElement;
        if (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA") {
          return;
        }
        e.preventDefault();
        update("letterheadImage", "");
        setIsSelected(false);
        setShowLayoutMenu(false);
        toast.success("Logo kop surat berhasil dihapus.");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSelected, isEditMode, update]);

  // Microsoft Word Style Drag Handles for Divider Line Height & Position
  const startDragDividerHeight = (e: React.MouseEvent, handle: "top" | "bottom") => {
    e.preventDefault();
    e.stopPropagation();
    if (!update) return;
    setIsDraggingDividerHeight(true);
    const startY = e.clientY;
    const startHeight = logoDividerHeight;
    let finalHeight = startHeight;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dy = moveEvent.clientY - startY;
      const delta = handle === "bottom" ? dy : -dy;
      finalHeight = Math.max(16, Math.min(100, Math.round(startHeight + delta)));
      setDividerDragHeight(finalHeight);
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setIsDraggingDividerHeight(false);
      setDividerDragHeight(null);
      update("letterheadLogoDividerHeight", finalHeight);
      toast.success(`Tinggi garis diatur ke ${finalHeight}px`);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const startDragDividerMove = (e: React.MouseEvent) => {
    if (!isEditMode || !update) return;
    if ((e.target as HTMLElement).classList.contains("letterhead-divider-handle")) return;
    if ((e.target as HTMLElement).closest(".letterhead-divider-quick-toolbar, .word-divider-popover")) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDividerSelected(true);
    setIsDraggingDividerMove(true);
    const startClientX = e.clientX;
    const startOffsetX = logoDividerOffsetX;
    let finalX = startOffsetX;
    let moved = false;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startClientX;
      if (Math.abs(dx) > 1) {
        moved = true;
        finalX = Math.max(-25, Math.min(25, Math.round(startOffsetX + dx)));
        setDividerDragOffset({ x: finalX, y: logoDividerOffsetY });
      }
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setIsDraggingDividerMove(false);
      setDividerDragOffset(null);
      if (moved) {
        update("letterheadLogoDividerOffsetX", finalX);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };


  // Deselect double rule divider when clicked outside
  useEffect(() => {
    if (!isDoubleRuleSelected) return;
    const handleClickOutsideDoubleRule = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (doubleRuleRef.current && !doubleRuleRef.current.contains(target) && !target.closest(".doc-ribbon-group, .doc-ribbon-bar, .doc-ribbon-tools-strip, .doc-table-popover")) {
        setIsDoubleRuleSelected(false);
        setShowDoubleRuleMenu(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutsideDoubleRule);
    return () => window.removeEventListener("mousedown", handleClickOutsideDoubleRule);
  }, [isDoubleRuleSelected]);

  // Deselect logo divider when clicked outside
  useEffect(() => {
    if (!isDividerSelected) return;
    const handleClickOutsideDivider = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (dividerRef.current && !dividerRef.current.contains(target) && !target.closest(".doc-ribbon-group, .doc-ribbon-bar, .doc-ribbon-tools-strip, .doc-table-popover")) {
        setIsDividerSelected(false);
        setShowDividerMenu(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutsideDivider);
    return () => window.removeEventListener("mousedown", handleClickOutsideDivider);
  }, [isDividerSelected]);

  // Keyboard shortcut: Delete / Backspace hides divider when selected
  useEffect(() => {
    if (!isDividerSelected || !isEditMode || !update) return;
    const handleDividerKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        const target = e.target as HTMLElement;
        if (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
        e.preventDefault();
        update("letterheadLogoDividerVisible", false);
        setIsDividerSelected(false);
        setShowDividerMenu(false);
        toast.success("Garis pemisah logo disembunyikan.");
      } else if (e.key === "Escape") {
        setIsDividerSelected(false);
        setShowDividerMenu(false);
      }
    };
    window.addEventListener("keydown", handleDividerKeyDown);
    return () => window.removeEventListener("keydown", handleDividerKeyDown);
  }, [isDividerSelected, isEditMode, update]);

  // Free Drag Move across Document Canvas
  const startDragMove = (e: React.MouseEvent) => {
    if (!isEditMode || !update) return;
    if ((e.target as HTMLElement).classList.contains("word-resize-handle")) return;
    if ((e.target as HTMLElement).closest(".word-layout-floating-btn, .word-layout-popover")) return;
    e.preventDefault();
    e.stopPropagation();

    setIsSelected(true);
    setIsMoving(true);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startLogoX = shipment.letterheadLogoX || 0;
    const startLogoY = shipment.letterheadLogoY || 0;
    let finalX = startLogoX;
    let finalY = startLogoY;
    let moved = false;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startClientX;
      const dy = moveEvent.clientY - startClientY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        moved = true;
        finalX = Math.max(-10, Math.min(260, startLogoX + dx));
        finalY = Math.max(-10, Math.min(80, startLogoY + dy));
        setDragMoveOffset({ x: finalX, y: finalY });
      }
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setIsMoving(false);
      setDragMoveOffset(null);
      if (moved) {
        update("letterheadLogoX", finalX);
        update("letterheadLogoY", finalY);
        update("letterheadLogoAlign", "custom");
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  // Handle Dragging like in Microsoft Word (Anchored accurately per handle so opposite corner stays locked!)
  const startDragHandle = (
    e: React.MouseEvent,
    handle: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!update || !imgRef.current) return;

    setIsDragging(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const startRect = imgRef.current.getBoundingClientRect();
    const aspectRatio = (startRect.width || 1) / (startRect.height || 1);
    const startHeight = startRect.height;
    const startLogoX = shipment.letterheadLogoX || 0;
    const startLogoY = shipment.letterheadLogoY || 0;
    let latestScale = activeScale;
    let latestShiftX = 0;
    let latestShiftY = 0;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      let deltaH = 0;

      if (handle === "se") {
        deltaH = (dx / aspectRatio + dy) / 2;
      } else if (handle === "nw") {
        deltaH = (-dx / aspectRatio - dy) / 2;
      } else if (handle === "ne") {
        deltaH = (dx / aspectRatio - dy) / 2;
      } else if (handle === "sw") {
        deltaH = (-dx / aspectRatio + dy) / 2;
      } else if (handle === "e") {
        deltaH = dx / aspectRatio;
      } else if (handle === "w") {
        deltaH = -dx / aspectRatio;
      } else if (handle === "s") {
        deltaH = dy;
      } else if (handle === "n") {
        deltaH = -dy;
      }

      const rawNewHeight = Math.max(20, startHeight + deltaH);
      const computedScale = Math.min(300, Math.max(30, Math.round((rawNewHeight / baseLogoHeight) * 100)));
      const actualNewHeight = Math.round(baseLogoHeight * (computedScale / 100));
      const actualDeltaH = actualNewHeight - startHeight;
      const actualDeltaW = actualDeltaH * aspectRatio;

      let sx = 0;
      let sy = 0;
      if (handle === "nw" || handle === "w" || handle === "sw") {
        sx = -actualDeltaW;
      }
      if (handle === "nw" || handle === "n" || handle === "ne") {
        sy = -actualDeltaH;
      }

      latestScale = computedScale;
      latestShiftX = Math.max(-10 - startLogoX, Math.min(260 - startLogoX, Math.round(sx)));
      latestShiftY = Math.max(-10 - startLogoY, Math.min(80 - startLogoY, Math.round(sy)));
      setDragScale(computedScale);
      setDragShift({ x: latestShiftX, y: latestShiftY });
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setIsDragging(false);
      setDragScale(null);
      setDragShift({ x: 0, y: 0 });
      update("letterheadLogoScale", latestScale);
      if (latestShiftX !== 0 || latestShiftY !== 0) {
        update("letterheadLogoX", Math.max(-10, Math.min(260, startLogoX + latestShiftX)));
        update("letterheadLogoY", Math.max(-10, Math.min(80, startLogoY + latestShiftY)));
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const isLogoCentered =
    layoutMode === "center" && (!shipment.letterheadImage || shipment.letterheadLogoAlign === "center");

  // Compute Word Wrap & Positioning CSS Styles
  let wrapStyles: React.CSSProperties = {};
  const isFloatingWrap = wrapMode === "behind" || wrapMode === "front";
  const isFlowWrap = wrapMode === "square" || wrapMode === "tight" || wrapMode === "through";

  if (isFloatingWrap) {
    wrapStyles = {
      position: "absolute",
      left: `${currentX}px`,
      top: `${currentY}px`,
      zIndex: wrapMode === "behind" ? 0 : 25,
      opacity: logoOpacity,
      pointerEvents: isEditMode ? "auto" : "none",
    };
  } else if (isFlowWrap) {
    const gapMargin = wrapMode === "tight" || wrapMode === "through" ? "2px 10px 4px 0" : "2px 16px 6px 0";
    const gapMarginRight = wrapMode === "tight" || wrapMode === "through" ? "2px 0 4px 10px" : "2px 0 6px 16px";
    wrapStyles = {
      float: alignMode === "right" ? "right" : "left",
      margin: alignMode === "right" ? gapMarginRight : gapMargin,
      display: "inline-block",
      position: "relative",
      opacity: logoOpacity,
    };
  } else if (wrapMode === "topBottom") {
    wrapStyles = {
      display: "block",
      margin: alignMode === "center" ? "0 auto 8px" : alignMode === "right" ? "0 0 8px auto" : "0 auto 8px 0",
      clear: "both",
      position: "relative",
      opacity: logoOpacity,
    };
  } else {
    // inline
    wrapStyles = {
      display: "inline-flex",
      position: "relative",
      opacity: logoOpacity,
    };
  }

  let borderStyles: React.CSSProperties = {};
  if (logoBorder === "solid") {
    borderStyles = { border: `1.5px solid ${shipment.letterheadLogoBorderColor || "#cbd5e1"}`, borderRadius: "4px", padding: "3px", background: "#ffffff" };
  } else if (logoBorder === "dashed") {
    borderStyles = { border: `1.5px dashed ${shipment.letterheadLogoBorderColor || "#94a3b8"}`, borderRadius: "4px", padding: "3px" };
  } else if (logoBorder === "rounded") {
    borderStyles = { border: `1.5px solid ${shipment.letterheadLogoBorderColor || "#cbd5e1"}`, borderRadius: "12px", overflow: "hidden", padding: "3px", background: "#ffffff" };
  } else if (logoBorder === "double") {
    borderStyles = { border: `4px double ${shipment.letterheadLogoBorderColor || "#0f2942"}`, borderRadius: "4px", padding: "3px", background: "#ffffff" };
  } else if (logoBorder === "oval") {
    borderStyles = { border: `2px solid ${shipment.letterheadLogoBorderColor || "#cbd5e1"}`, borderRadius: "9999px", overflow: "hidden", padding: "4px", background: "#ffffff" };
  }

  const shadowStyles: React.CSSProperties = logoShadow
    ? { boxShadow: "0 8px 20px rgba(15, 23, 42, 0.22)" }
    : {};

  // Compute divider line style (boxSizing: content-box ensures crisp white gap between double rules!)
  const effectiveDividerColor = dividerColor || "#0f2942";
  let dividerLineStyles: React.CSSProperties = {
    marginTop: `${dividerGap !== undefined ? Math.min(3, Math.max(0, dividerGap)) : 1}px`,
    marginBottom: "4px",
    boxSizing: "border-box",
    width: "100%",
    WebkitPrintColorAdjust: "exact" as any,
    printColorAdjust: "exact" as any,
  };
  if (dividerStyle === "none") {
    dividerLineStyles.display = "none";
  } else if (dividerStyle === "double") {
    dividerLineStyles.boxSizing = "content-box";
    dividerLineStyles.borderTop = `2px solid ${effectiveDividerColor}`;
    dividerLineStyles.borderBottom = `1px solid ${effectiveDividerColor}`;
    dividerLineStyles.height = "2px";
    dividerLineStyles.backgroundColor = "transparent";
  } else if (dividerStyle === "thick-thin") {
    dividerLineStyles.boxSizing = "content-box";
    dividerLineStyles.borderTop = `2.5px solid ${effectiveDividerColor}`;
    dividerLineStyles.borderBottom = `1px solid ${effectiveDividerColor}`;
    dividerLineStyles.height = "2px";
    dividerLineStyles.backgroundColor = "transparent";
  } else if (dividerStyle === "thin-thick") {
    dividerLineStyles.boxSizing = "content-box";
    dividerLineStyles.borderTop = `1px solid ${effectiveDividerColor}`;
    dividerLineStyles.borderBottom = `2.5px solid ${effectiveDividerColor}`;
    dividerLineStyles.height = "2px";
    dividerLineStyles.backgroundColor = "transparent";
  } else if (dividerStyle === "single") {
    dividerLineStyles.borderBottom = `1.5px solid ${effectiveDividerColor}`;
    dividerLineStyles.height = "0px";
  } else if (dividerStyle === "thin") {
    dividerLineStyles.borderBottom = `1px solid ${effectiveDividerColor}`;
    dividerLineStyles.height = "0px";
  } else if (dividerStyle === "bold") {
    dividerLineStyles.borderBottom = `3.5px solid ${effectiveDividerColor}`;
    dividerLineStyles.height = "0px";
  } else if (dividerStyle === "dashed") {
    dividerLineStyles.borderBottom = `2px dashed ${effectiveDividerColor}`;
    dividerLineStyles.height = "0px";
  } else if (dividerStyle === "dotted") {
    dividerLineStyles.borderBottom = `2.5px dotted ${effectiveDividerColor}`;
    dividerLineStyles.height = "0px";
  } else if (dividerStyle === "accent-gradient") {
    dividerLineStyles.background = `linear-gradient(90deg, ${effectiveDividerColor} 0%, ${effectiveDividerColor} 74%, #059669 74%, #059669 91%, #d97706 91%, #d97706 100%)`;
    dividerLineStyles.height = "3.5px";
    dividerLineStyles.borderRadius = "1px";
  } else {
    dividerLineStyles.borderBottom = `2px solid ${effectiveDividerColor}`;
    dividerLineStyles.height = "0px";
  }

  const totalTranslateX = (!isFloatingWrap ? currentX : 0) + (isDragging ? dragShift.x : 0);
  const totalTranslateY = (!isFloatingWrap ? currentY : 0) + (isDragging ? dragShift.y : 0);

  return (
    <div
      className={`paper-letterhead-wrap group/kop relative ${letterheadMode === "hidden" ? "letterhead-hidden" : ""}`}
      style={{
        paddingTop: letterheadMode === "hidden" ? 0 : "2px",
        marginBottom: letterheadMode === "hidden" ? (isEditMode ? "6px" : "0px") : "4px",
        ["--letterhead-divider-gap" as any]: `${dividerGap}px`,
        ["--logo-scale" as any]: `${activeScale / 100}`,
        ["--kop-line-height" as any]: `${kopLineHeight}`,
        ["--kop-line-spacing" as any]: `${lineSpacing}px`,
      }}
    >
      {/* Hidden file input for Upload Logo / Letterhead (Universal: PDF, Word, Excel, CSV, Images) */}
      <input
        ref={quickFileInputRef}
        type="file"
        accept="image/*,application/pdf,.pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,text/csv"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && onLetterheadImage) {
            onLetterheadImage(file);
          }
          e.target.value = "";
        }}
      />

      {/* MODE 0: HIDDEN INCODOCS MODE (Logo & Identitas menyatu di dalam kotak Seller) */}
      {letterheadMode === "hidden" ? (
        isEditMode ? (
          <div className="no-print py-1.5 px-3 mb-2 bg-blue-50 border border-blue-200 rounded-md text-[11px] text-blue-900 flex items-center justify-between">
            <span className="font-semibold">
              Mode IncoDocs Aktif: Kop surat atas disembunyikan. Logo dan identitas eksportir tampil terintegrasi di dalam kotak Seller.
            </span>
            <button
              type="button"
              onClick={() => update && update("letterheadMode", "standard")}
              className="text-blue-700 hover:text-blue-900 font-bold underline ml-2"
            >
              Tampilkan Kop Atas
            </button>
          </div>
        ) : null
      ) : letterheadMode === "banner" && shipment.letterheadBannerImage ? (
        <div
          className="letterhead-banner-wrap relative overflow-hidden"
          contentEditable={false}
          style={
            shipment.letterheadBleed !== false && docMargins
              ? {
                  marginTop: `-${docMargins.top}mm`,
                  marginLeft: `-${docMargins.left}mm`,
                  marginRight: `-${docMargins.right}mm`,
                  width: `calc(100% + ${docMargins.left + docMargins.right}mm)`,
                  marginBottom: "14px",
                }
              : { marginBottom: "14px" }
          }
        >
          <img
            src={shipment.letterheadBannerImage}
            alt="Kop Surat Resmi Perusahaan"
            style={{
              width: "100%",
              height: `${bannerHeight}px`,
              objectFit: shipment.letterheadBleed !== false ? "cover" : "contain",
              objectPosition: "top right",
              display: "block",
            }}
          />
          {isEditMode && (
            <div className="no-print flex items-center justify-end gap-2 mt-1.5 px-3">
              <span className="text-[10px] text-slate-500 font-medium">Tinggi Banner: {bannerHeight}px</span>
              <input
                type="range"
                min="50"
                max="240"
                value={bannerHeight}
                onChange={(e) => update && update("letterheadBannerHeight", Number(e.target.value))}
                style={{ width: "90px", accentColor: "#0f766e" }}
              />
              <button
                type="button"
                onClick={() => update && update("letterheadBleed", !shipment.letterheadBleed)}
                className="text-[10px] px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 rounded border border-slate-300 font-medium shadow-xs"
                title="Ratakan kop hingga menyentuh tepi kertas A4 (Full Bleed)"
              >
                {shipment.letterheadBleed !== false ? "✓ Full Bleed (Tepi Kertas)" : "Margin Normal"}
              </button>
              <button
                type="button"
                onClick={() => update && update("letterheadMode", "standard")}
                className="text-[10px] px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded border border-slate-300 font-medium"
              >
                Kembali ke Kop Standar
              </button>
            </div>
          )}
        </div>
      ) : (
        /* MODE 2: STANDARD EDITABLE KOP SURAT (Left / Center / Split) */
        <div
          className="paper-letterhead-content"
          style={{
            paddingLeft:
              layoutMode === "geometric" && normalizeGeometricStyle(shipment.letterheadGeometricStyle) === "sidebar-spine"
                ? "24px"
                : undefined,
            paddingTop:
              layoutMode === "geometric" && normalizeGeometricStyle(shipment.letterheadGeometricStyle) === "horizon-banner"
                ? "40px"
                : "2px",
            paddingBottom: "1px",
            marginBottom: "0px",
          }}
        >
          <div
            className="letterhead-brand"
            style={{
              display: "flex",
              flexDirection:
                layoutMode === "center" && (!shipment.letterheadImage || shipment.letterheadLogoAlign === "center")
                  ? "column"
                  : "row",
              alignItems: "center",
              justifyContent:
                layoutMode === "split"
                  ? "space-between"
                  : layoutMode === "center" && (!shipment.letterheadImage || shipment.letterheadLogoAlign === "center")
                  ? "center"
                  : "flex-start",
              textAlign:
                layoutMode === "center" && (!shipment.letterheadImage || shipment.letterheadLogoAlign === "center")
                  ? "center"
                  : "left",
              gap:
                layoutMode === "center" && (!shipment.letterheadImage || shipment.letterheadLogoAlign === "center")
                  ? "6px"
                  : "0px",
              width: "100%",
            }}
          >
            {effectiveLogoImage ? (
              <div
                ref={containerRef}
                contentEditable={false}
                className={`letterhead-logo-container ${isEditMode && isSelected ? "word-image-selected" : ""}`}
                style={{
                  ...wrapStyles,
                  ...borderStyles,
                  ...shadowStyles,
                  transform: `translate(${totalTranslateX}px, ${totalTranslateY}px) rotate(${logoRotate}deg)`,
                  outline: isEditMode && isSelected ? "1.5px solid #2563eb" : undefined,
                  outlineOffset: "2px",
                  cursor: isEditMode ? (isMoving ? "grabbing" : "grab") : "default",
                  userSelect: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "2px",
                  overflow: "visible",
                  flexShrink: 0,
                }}
                onMouseDown={(e) => {
                  if (isEditMode) {
                    startDragMove(e);
                  }
                }}
                onClick={(e) => {
                  if (isEditMode) {
                    e.stopPropagation();
                    setIsSelected(true);
                  }
                }}
                onDoubleClick={(e) => {
                  if (isEditMode && update) {
                    e.stopPropagation();
                    update("letterheadLogoScale", 100);
                    update("letterheadLogoX", 0);
                    update("letterheadLogoY", 0);
                    update("letterheadLogoWrap", "inline");
                    toast.success("Ukuran & posisi logo di-reset ke standar 100%");
                  }
                }}
                title={
                  isEditMode
                    ? "Klik untuk memilih logo, geser untuk memindahkan posisi, atau tarik titik sudutnya (seperti di Microsoft Word)"
                    : undefined
                }
              >
                <img
                  ref={imgRef}
                  src={effectiveLogoImage}
                  alt="Logo Resmi Perusahaan"
                  className="letterhead-logo"
                  draggable={false}
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.src !== DEFAULT_INDICO_LOGO) {
                      target.src = DEFAULT_INDICO_LOGO;
                      if (update) update("letterheadImage", DEFAULT_INDICO_LOGO);
                    }
                  }}
                  style={{
                    height: `${scaledHeight}px`,
                    minHeight: "36px",
                    minWidth: "36px",
                    maxHeight: `${Math.round(200 * (activeScale / 100))}px`,
                    maxWidth: `${Math.round(400 * (activeScale / 100))}px`,
                    width: "auto",
                    objectFit: "contain",
                    transform: `scale(${flipH}, ${flipV})`,
                    transition: isDragging || isMoving ? "none" : "height 0.1s ease",
                    pointerEvents: isDragging || isMoving ? "none" : "auto",
                  }}
                />

                {/* Microsoft Word Style 8 Resize Handles & Floating Layout Options */}
                {isEditMode && isSelected && (
                  <>
                    {/* NW (Top-Left) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ top: "-5px", left: "-5px", cursor: "nwse-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "nw")}
                      title="Tarik sudut kiri-atas (sudut kanan-bawah terkunci)"
                    />
                    {/* N (Top-Center) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ top: "-5px", left: "calc(50% - 4.5px)", cursor: "ns-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "n")}
                      title="Tarik sisi atas"
                    />
                    {/* NE (Top-Right) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ top: "-5px", right: "-5px", cursor: "nesw-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "ne")}
                      title="Tarik sudut kanan-atas (sudut kiri-bawah terkunci)"
                    />
                    {/* E (Middle-Right) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ top: "calc(50% - 4.5px)", right: "-5px", cursor: "ew-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "e")}
                      title="Tarik sisi kanan"
                    />
                    {/* SE (Bottom-Right) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ bottom: "-5px", right: "-5px", cursor: "nwse-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "se")}
                      title="Tarik sudut kanan-bawah (sudut kiri-atas terkunci)"
                    />
                    {/* S (Bottom-Center) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ bottom: "-5px", left: "calc(50% - 4.5px)", cursor: "ns-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "s")}
                      title="Tarik sisi bawah"
                    />
                    {/* SW (Bottom-Left) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ bottom: "-5px", left: "-5px", cursor: "nesw-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "sw")}
                      title="Tarik sudut kiri-bawah (sudut kanan-atas terkunci)"
                    />
                    {/* W (Middle-Left) */}
                    <div
                      className="word-resize-handle no-print"
                      style={{ top: "calc(50% - 4.5px)", left: "-5px", cursor: "ew-resize" }}
                      onMouseDown={(e) => startDragHandle(e, "w")}
                      title="Tarik sisi kiri"
                    />

                    {/* Size Indicator Tooltip while dragging */}
                    {isDragging && (
                      <div
                        className="word-resize-tooltip no-print"
                        contentEditable={false}
                        style={{
                          position: "absolute",
                          bottom: "-26px",
                          left: "50%",
                          transform: "translateX(-50%)",
                          background: "rgba(15, 23, 42, 0.9)",
                          color: "#ffffff",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          fontSize: "10px",
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          pointerEvents: "none",
                          zIndex: 35,
                          boxShadow: "0 2px 5px rgba(0,0,0,0.2)",
                        }}
                      >
                        {activeScale}% ({(scaledHeight * 0.0264).toFixed(2)} cm)
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : isEditMode ? (
              <div
                className="letterhead-crest-badge no-print"
                contentEditable={false}
                style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: "5px" }}
              >
                <div
                  onClick={() => quickFileInputRef.current?.click()}
                  title="Klik untuk memilih file logo atau dokumen kop surat (PDF, Word, Excel, CSV, PNG, JPG)"
                  role="button"
                  tabIndex={0}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "3px 8px",
                    background: "#f8fafc",
                    border: "1px dashed #cbd5e1",
                    borderRadius: "4px",
                    cursor: "pointer",
                    fontSize: "10px",
                    fontWeight: 600,
                    color: "#475569",
                  }}
                >
                  <Upload size={13} className="text-slate-500" />
                  <span>+ Upload Logo</span>
                </div>
                {update && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      update("letterheadImage", DEFAULT_INDICO_LOGO);
                      update("letterheadLogoScale", 100);
                      update("letterheadLogoX", 0);
                      update("letterheadLogoY", 0);
                      update("letterheadLogoWrap", "inline");
                      toast.success("Logo Indico Export Indonesia berhasil dipasang!");
                    }}
                    style={{
                      padding: "2px 6px",
                      fontSize: "9.5px",
                      fontWeight: 600,
                      borderRadius: "3px",
                      border: "1px solid #bbf7d0",
                      background: "#f0fdf4",
                      color: "#15803d",
                      cursor: "pointer",
                    }}
                    title="Gunakan Logo Resmi Indico Export Indonesia"
                  >
                    Logo Indico Standar
                  </button>
                )}
              </div>
            ) : null}

            {effectiveLogoImage && !isLogoCentered && logoDividerVisible && (
              <div
                ref={dividerRef}
                className={`letterhead-logo-divider-wrapper ${isEditMode && isDividerSelected ? "selected" : ""}`}
                contentEditable={false}
                onMouseDown={(e) => {
                  if (isEditMode) startDragDividerMove(e);
                }}
                onClick={(e) => {
                  if (isEditMode) {
                    e.stopPropagation();
                    setIsSelected(false);
                    setShowLayoutMenu(false);
                    setIsDoubleRuleSelected(false);
                    setIsDividerSelected(true);
                    window.dispatchEvent(new CustomEvent("eksporflow:line-focus", { detail: { hasLine: true, target: "divider" } }));
                  }
                }}
                style={{
                  position: "relative",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  height: `${logoDividerHeight}px`,
                  width: "18px",
                  marginLeft: `${logoDividerMarginLeft}px`,
                  marginRight: `${logoDividerMarginRight}px`,
                  transform: `translate(${logoDividerOffsetX}px, ${logoDividerOffsetY}px)`,
                  cursor: isEditMode ? (isDraggingDividerMove ? "grabbing" : "grab") : "default",
                  userSelect: "none",
                  flexShrink: 0,
                  alignSelf: "center",
                  zIndex: isDividerSelected ? 40 : 5,
                }}
                title={
                  isEditMode
                    ? "Garis Pemisah (1,5 pt): Klik untuk format, geser titik atas/bawah untuk atur tinggi, atau geser ke samping untuk atur jarak (Word)"
                    : undefined
                }
              >
                {/* The actual visible crisp divider line */}
                <div
                  className="letterhead-logo-divider"
                  style={{
                    width: "0px",
                    height: "100%",
                    borderLeft: `${logoDividerWidth}px ${logoDividerStyle} ${logoDividerColor}`,
                    background: "transparent",
                    pointerEvents: "none",
                    boxSizing: "border-box",
                    WebkitPrintColorAdjust: "exact" as any,
                    printColorAdjust: "exact" as any,
                  }}
                />

                {/* MS Word Interactive Resize Handles (Top & Bottom) & Action Bar */}
                {isEditMode && isDividerSelected && (
                  <>
                    <span
                      className="letterhead-divider-handle top no-print"
                      onMouseDown={(e) => startDragDividerHeight(e, "top")}
                      title="Tarik ke atas/bawah untuk ubah tinggi garis (Microsoft Word)"
                    />
                    <span
                      className="letterhead-divider-handle bottom no-print"
                      onMouseDown={(e) => startDragDividerHeight(e, "bottom")}
                      title="Tarik ke atas/bawah untuk ubah tinggi garis (Microsoft Word)"
                    />

                    
                  </>
                )}
              </div>
            )}

            {/* If logo divider was hidden, show a subtle restore trigger button in edit mode */}
            {effectiveLogoImage && !isLogoCentered && !logoDividerVisible && isEditMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (update) {
                    update("letterheadLogoDividerVisible", true);
                    update("letterheadLogoDividerWidth", 1.5);
                    update("letterheadLogoDividerMarginLeft", 8);
                    update("letterheadLogoDividerMarginRight", 8);
                    setIsDividerSelected(true);
                    setShowDividerMenu(true);
                    toast.success("Garis pemisah logo (1,5 pt) dimunculkan kembali.");
                  }
                }}
                className="no-print my-auto mx-1 px-1.5 py-0.5 border border-dashed border-blue-400 bg-blue-50 text-blue-600 rounded text-[9.5px] font-medium hover:bg-blue-100 flex items-center gap-1 transition-colors flex-shrink-0"
                title="Tampilkan kembali garis pemisah logo (1,5 pt seperti di Word)"
              >
                <span>+ Garis 1,5</span>
              </button>
            )}

            {/* CLEAN EXECUTIVE CORPORATE LETTERHEAD TEMPLATES */}
            {layoutMode === "split" ? (
              /* MODE SPLIT: Executive Left-Right Corporate Header */
              <div
                className="letterhead-text doc-layout-split"
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "16px",
                }}
              >
                {/* Left Identity Column */}
                <div style={{ textAlign: "left", flex: "1 1 auto", minWidth: 0, paddingRight: "4px" }}>
                  <h1
                    className="company-name"
                    style={{
                      fontSize: "13.5pt",
                      fontWeight: 800,
                      letterSpacing: "0.03em",
                      color: dividerColor,
                      margin: `0 0 ${Math.max(2, lineSpacing)}px 0`,
                      lineHeight: 1.15,
                      whiteSpace: "normal",
                      wordBreak: "break-word",
                      overflowWrap: "break-word",
                      fontFamily: "'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif",
                    }}
                    onBlur={(e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (update && text && text !== exporterName) {
                        update("exporter", text);
                      }
                    }}
                  >
                    {exporterName}
                  </h1>
                  <p
                    className="company-tagline"
                    style={{
                      fontSize: "7.2pt",
                      fontWeight: 700,
                      letterSpacing: "0.05em",
                      color: "#334155",
                      margin: 0,
                      lineHeight: 1.25,
                      whiteSpace: "normal",
                      wordBreak: "break-word",
                      textTransform: "uppercase",
                    }}
                    onBlur={(e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (text !== exporterTagline) {
                        setCustomTagline(text);
                      }
                    }}
                  >
                    {exporterTagline}
                  </p>
                </div>

                {/* Right Corporate Contact Column */}
                {showAddressInHeader && (
                  <div
                    style={{
                      borderLeft: "1.5px solid #cbd5e1",
                      paddingLeft: "12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: `${Math.max(0, lineSpacing)}px`,
                      textAlign: "left",
                      flex: "0 0 auto",
                      maxWidth: "285px",
                      minWidth: "220px",
                    }}
                  >
                    <p
                      className="company-details"
                      style={{
                        fontSize: "8.2pt",
                        lineHeight: 1.3,
                        color: "#1e293b",
                        fontWeight: 500,
                        margin: 0,
                        wordBreak: "break-word",
                      }}
                      onBlur={(e) => {
                        const text = e.currentTarget.innerText.trim();
                        if (update && text) {
                          update("letterheadText", `Head Office: ${text}`);
                        }
                      }}
                    >
                      <strong style={{ fontWeight: 700, color: dividerColor }}>
                        {addressLabel}:{" "}
                      </strong>
                      {addressBody}
                    </p>

                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px" }}>
                      <span style={{ whiteSpace: "nowrap" }}>
                        <strong style={{ fontSize: "8.2pt", fontWeight: 700, color: dividerColor }}>
                          Tel:{" "}
                        </strong>
                        <span
                          className="company-contact"
                          style={{ fontSize: "8.2pt", fontWeight: 500, color: "#1e293b" }}
                          onBlur={(e) => updateContactPart("tel", e.currentTarget.innerText)}
                        >
                          {telVal}
                        </span>
                      </span>
                      <span style={{ color: "#94a3b8", fontSize: "8pt" }}>|</span>
                      <span style={{ whiteSpace: "nowrap" }}>
                        <strong style={{ fontSize: "8.2pt", fontWeight: 700, color: dividerColor }}>
                          Email:{" "}
                        </strong>
                        <span
                          className="company-contact"
                          style={{ fontSize: "8.2pt", fontWeight: 500, color: "#1e293b" }}
                          onBlur={(e) => updateContactPart("email", e.currentTarget.innerText)}
                        >
                          {emailVal}
                        </span>
                      </span>
                    </div>

                    <div style={{ whiteSpace: "nowrap" }}>
                      <strong style={{ fontSize: "8.2pt", fontWeight: 700, color: dividerColor }}>
                        Web:{" "}
                      </strong>
                      <span
                        className="company-contact"
                        style={{ fontSize: "8.2pt", fontWeight: 500, color: "#1e293b" }}
                        onBlur={(e) => updateContactPart("web", e.currentTarget.innerText)}
                      >
                        {webVal}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : isLogoCentered ? (
              /* MODE CENTER: Classic Diplomatic / Chamber of Commerce Symmetrical Header (only when logo is centered on top or no logo) */
              <div
                className="letterhead-text doc-layout-center"
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                  gap: `${Math.max(2, lineSpacing)}px`,
                }}
              >
                <h1
                  className="company-name"
                  style={{
                    fontSize: "17pt",
                    fontWeight: 800,
                    letterSpacing: "0.055em",
                    color: dividerColor,
                    margin: 0,
                    lineHeight: 1.1,
                    fontFamily: "'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif",
                  }}
                  onBlur={(e) => {
                    const text = e.currentTarget.innerText.trim();
                    if (update && text && text !== exporterName) {
                      update("exporter", text);
                    }
                  }}
                >
                  {exporterName}
                </h1>

                <p
                  className="company-tagline"
                  style={{
                    fontSize: "7.8pt",
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    color: "#334155",
                    margin: 0,
                    textTransform: "uppercase",
                  }}
                  onBlur={(e) => {
                    const text = e.currentTarget.innerText.trim();
                    if (text !== exporterTagline) {
                      setCustomTagline(text);
                    }
                  }}
                >
                  {exporterTagline}
                </p>

                {showAddressInHeader && (
                  <>
                    <div style={{ marginTop: "2px", whiteSpace: "nowrap" }}>
                      <strong style={{ fontSize: "8.6pt", fontWeight: 700, color: dividerColor }}>
                        {addressLabel}:{" "}
                      </strong>
                      <span
                        className="company-details"
                        style={{ fontSize: "8.6pt", color: "#1e293b", fontWeight: 500 }}
                        onBlur={(e) => {
                          const text = e.currentTarget.innerText.trim();
                          if (update && text) {
                            update("letterheadText", `Head Office: ${text}`);
                          }
                        }}
                      >
                        {addressBody}
                      </span>
                    </div>

                    <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "10px", whiteSpace: "nowrap" }}>
                      <span>
                        <strong style={{ fontSize: "8.6pt", fontWeight: 700, color: dividerColor }}>
                          Tel:{" "}
                        </strong>
                        <span
                          className="company-contact"
                          style={{ fontSize: "8.6pt", fontWeight: 500, color: "#1e293b" }}
                          onBlur={(e) => updateContactPart("tel", e.currentTarget.innerText)}
                        >
                          {telVal}
                        </span>
                      </span>
                      <span style={{ color: "#94a3b8", fontSize: "8.5pt" }}>|</span>
                      <span>
                        <strong style={{ fontSize: "8.6pt", fontWeight: 700, color: dividerColor }}>
                          Email:{" "}
                        </strong>
                        <span
                          className="company-contact"
                          style={{ fontSize: "8.6pt", fontWeight: 500, color: "#1e293b" }}
                          onBlur={(e) => updateContactPart("email", e.currentTarget.innerText)}
                        >
                          {emailVal}
                        </span>
                      </span>
                      <span style={{ color: "#94a3b8", fontSize: "8.5pt" }}>|</span>
                      <span>
                        <strong style={{ fontSize: "8.6pt", fontWeight: 700, color: dividerColor }}>
                          Web:{" "}
                        </strong>
                        <span
                          className="company-contact"
                          style={{ fontSize: "8.6pt", fontWeight: 500, color: "#1e293b" }}
                          onBlur={(e) => updateContactPart("web", e.currentTarget.innerText)}
                        >
                          {webVal}
                        </span>
                      </span>
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* MODE LEFT (DEFAULT): Clean Authoritative International Corporate Stationery */
              <div
                className="letterhead-text doc-layout-left"
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  textAlign: "left",
                  paddingRight: layoutMode === "geometric" ? "140px" : undefined,
                }}
              >
                {/* Row 1: Company Name */}
                <h1
                  className="company-name"
                  style={{
                    fontSize: "15pt",
                    fontWeight: "bold",
                    letterSpacing: "0.03em",
                    color: dividerColor || (layoutMode === "geometric" ? "#005f73" : "#0f2942"),
                    margin: "1px 0 1px",
                    lineHeight: 1.15,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    fontFamily: "'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif",
                    textTransform: "uppercase",
                  }}
                  onBlur={(e) => {
                    const text = e.currentTarget.innerText.trim();
                    if (update && text && text !== exporterName) {
                      update("exporter", text);
                    }
                  }}
                >
                  {exporterName}
                </h1>

                {/* Row 2: Business Scope / Tagline */}
                <p
                  className="company-tagline"
                  style={{
                    fontSize: "8.5pt",
                    fontFamily: "Calibri, 'Segoe UI', Arial, sans-serif",
                    fontWeight: "bold",
                    letterSpacing: "0.015em",
                    color: "#008000",
                    margin: "1px 0",
                    lineHeight: 1.15,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    textTransform: "uppercase",
                  }}
                  onBlur={(e) => {
                    const text = e.currentTarget.innerText.trim();
                    if (text !== exporterTagline) {
                      setCustomTagline(text);
                    }
                  }}
                >
                  {exporterTagline}
                </p>

                {showAddressInHeader && (
                  /* Row 3: Head Office Address */
                  <div
                    className="company-details"
                    style={{
                      fontSize: "8pt",
                      fontFamily: "Calibri, 'Segoe UI', Arial, sans-serif",
                      lineHeight: 1.15,
                      color: "#334155",
                      fontWeight: "normal",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      margin: "1px 0 0 0",
                    }}
                    onBlur={(e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (update && text) {
                        update("letterheadText", text);
                      }
                    }}
                  >
                    <strong
                      style={{
                        fontSize: "8pt",
                        fontWeight: "bold",
                        textTransform: "uppercase",
                        color: dividerColor || "#0f2942",
                        fontStyle: "normal",
                      }}
                    >
                      HEAD OFFICE:{" "}
                    </strong>
                    <span style={{ fontSize: "8pt", fontStyle: "italic", fontWeight: "normal", color: "#334155" }}>
                      {addressBody}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {letterheadMode !== "hidden" && (
        layoutMode === "geometric" && normalizeGeometricStyle(shipment.letterheadGeometricStyle) === "ribbon-divider" ? (
          <GeometricRibbonStrip color={dividerColor} />
        ) : dividerStyle === "double" ? (
          <div
            ref={doubleRuleRef}
            className={`letterhead-divider-line letterhead-double-rule ${isEditMode && isDoubleRuleSelected ? "selected" : ""}`}
            onClick={(e) => {
              if (isEditMode) {
                e.stopPropagation();
                setIsSelected(false);
                setIsDividerSelected(false);
                setIsDoubleRuleSelected(true);
                window.dispatchEvent(new CustomEvent("eksporflow:line-focus", { detail: { hasLine: true, target: "double-rule" } }));
              }
            }}
            style={{
              width: "100%",
              marginTop: `${dividerGap}px`,
              marginBottom: "4px",
              clear: "both",
              display: "block",
              cursor: isEditMode ? "pointer" : "default",
              position: "relative",
            }}
            title={isEditMode ? "Garis Ganda: Klik untuk atur jarak ke tulisan kop surat & warna garis" : undefined}
          >
            <div style={{ height: "2.5px", backgroundColor: effectiveDividerColor, width: "100%", marginBottom: "2px" }} />
            <div style={{ height: "1px", backgroundColor: effectiveDividerColor, width: "100%" }} />

            
          </div>
        ) : dividerStyle === "thick-thin" ? (
          <div
            className="letterhead-divider-line letterhead-thick-thin-rule"
            style={{
              width: "100%",
              marginTop: `${dividerGap !== undefined ? Math.min(3, Math.max(0, dividerGap)) : 1}px`,
              marginBottom: "4px",
              clear: "both",
              display: "block",
            }}
          >
            <div style={{ height: "3px", backgroundColor: effectiveDividerColor, width: "100%", marginBottom: "2px" }} />
            <div style={{ height: "1px", backgroundColor: effectiveDividerColor, width: "100%" }} />
          </div>
        ) : dividerStyle === "thin-thick" ? (
          <div
            className="letterhead-divider-line letterhead-thin-thick-rule"
            style={{
              width: "100%",
              marginTop: `${dividerGap !== undefined ? Math.min(3, Math.max(0, dividerGap)) : 1}px`,
              marginBottom: "4px",
              clear: "both",
              display: "block",
            }}
          >
            <div style={{ height: "1px", backgroundColor: effectiveDividerColor, width: "100%", marginBottom: "2px" }} />
            <div style={{ height: "3px", backgroundColor: effectiveDividerColor, width: "100%" }} />
          </div>
        ) : (
          <div
            className="letterhead-divider-line"
            style={
              layoutMode === "geometric"
                ? {
                    height: "0px",
                    borderBottom: `1.5px solid ${dividerColor || "#334155"}`,
                    marginTop: `${Math.max(0, dividerGap)}px`,
                    marginBottom: `${Math.max(2, dividerGap + 4)}px`,
                    width: "100%",
                  }
                : dividerLineStyles
            }
          />
        )
      )}
    </div>
  );
}

// --------------------------------------------------------------------------
// Official Letterhead Footer Component (Kop Surat Bawah Grafis & Legal Disclaimer)
// --------------------------------------------------------------------------
function OfficialFooter({
  shipment,
  isEditMode = false,
  update,
  docMargins,
}: {
  shipment: Shipment;
  isEditMode?: boolean;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  docMargins?: { top: number; bottom: number; left: number; right: number };
}) {
  const footerInputRef = useRef<HTMLInputElement | null>(null);
  const footerImage = shipment.letterheadFooterImage;
  const footerEnabled = shipment.letterheadFooterEnabled !== false;
  const footerHeight = shipment.letterheadFooterHeight ?? 65;
  const showLegalText = shipment.docFooterEnabled && shipment.docFooterText;
  const isBleed = shipment.letterheadBleed !== false;
  const isGeometric = shipment.letterheadLayout === "geometric";

  const rawContact = shipment.exporterContact || "";
  const contactStr =
    !rawContact || rawContact.trim() === "Telp: +62 812 3456 7890 · Email: official@indicoexport.com"
      ? "Tel: +62 812-3456-7890  |  Email: official@indicoexport.com  |  Web: www.indicoexport.com"
      : rawContact;
  const telMatch = contactStr.match(/(?:Telp?|Phone|HP|WA)\s*:\s*([^|·•\n]+)/i);
  const emailMatch = contactStr.match(/(?:Email|E-mail|Mail)\s*:\s*([^|·•\n]+)/i);
  const webMatch = contactStr.match(/(?:Web|Website|Site)\s*:\s*([^|·•\n]+)/i);
  const telVal = telMatch ? telMatch[1].trim() : "+62 812-3456-7890";
  const emailVal = emailMatch ? emailMatch[1].trim() : "official@indicoexport.com";
  const webVal = webMatch ? webMatch[1].trim() : "www.indicoexport.com";

  const handleUploadFooter = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (update) {
        update("letterheadFooterImage", String(reader.result));
        update("letterheadFooterEnabled", true);
        toast.success("Kop surat bawah (footer grafis) berhasil diperbarui!");
      }
    };
    reader.readAsDataURL(file);
  };

  if (!footerImage && !showLegalText && !isGeometric) return null;

  return (
    <div
      className="official-document-footer mt-auto pt-4 break-inside-avoid print:break-inside-avoid relative z-10"
      contentEditable={false}
      style={
        isBleed && footerImage && footerEnabled && docMargins
          ? {
              marginBottom: `-${docMargins.bottom}mm`,
              marginLeft: `-${docMargins.left}mm`,
              marginRight: `-${docMargins.right}mm`,
              width: `calc(100% + ${docMargins.left + docMargins.right}mm)`,
              userSelect: "none",
            }
          : { userSelect: "none" }
      }
    >
      {/* 1. Diverse Positional Geometric Model Footer & Adaptive Contact Info */}
      {isGeometric && (
        <GeometricFooterDecorations
          style={shipment.letterheadGeometricStyle || "teal-slant"}
          color={shipment.letterheadDividerColor || "#005f73"}
          docMargins={docMargins}
          tel={telVal}
          email={emailVal}
          web={webVal}
        />
      )}

      {/* Graphic Letterhead Footer (e.g. Modern Teal Geometric or Corporate Branding) */}
      {footerImage && footerEnabled && (
        <div className="relative group/footer-img mb-1">
          <img
            src={footerImage}
            alt="Kop Surat Bawah Resmi (Footer)"
            style={{
              width: "100%",
              height: `${footerHeight}px`,
              objectFit: isBleed ? "cover" : "contain",
              objectPosition: "bottom left",
              display: "block",
            }}
          />
          {isEditMode && (
            <div className="no-print opacity-0 group-hover/footer-img:opacity-100 transition-opacity flex items-center justify-end gap-2 mt-1 py-1 px-2 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600">
              <span className="font-semibold text-slate-700">Footer Grafis Bawah:</span>
              <span>Tinggi: {footerHeight}px</span>
              <input
                type="range"
                min="35"
                max="160"
                value={footerHeight}
                onChange={(e) => update && update("letterheadFooterHeight", Number(e.target.value))}
                style={{ width: "80px", accentColor: "#0d9488" }}
              />
              <button
                type="button"
                onClick={() => update && update("letterheadBleed", !shipment.letterheadBleed)}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border text-slate-700 font-medium"
              >
                {isBleed ? "✓ Full Bleed" : "Margin Normal"}
              </button>
              <button
                type="button"
                onClick={() => footerInputRef.current?.click()}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 border text-slate-700 font-medium"
              >
                Ganti Gambar
              </button>
              <button
                type="button"
                onClick={() => update && update("letterheadFooterEnabled", false)}
                className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 font-medium"
              >
                Sembunyikan
              </button>
              <button
                type="button"
                onClick={() => {
                  if (update) {
                    update("letterheadFooterImage", "");
                    update("letterheadFooterEnabled", false);
                  }
                }}
                className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-medium"
              >
                Hapus
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hidden file input for quick footer image upload */}
      <input
        ref={footerInputRef}
        type="file"
        accept="image/*,.pdf,.docx"
        className="hidden"
        onChange={handleUploadFooter}
      />

      {/* Legal Confidential Notice & Disclaimer */}
      {showLegalText && (
        <div className="doc-footer-legal-bar text-[9px] text-slate-400 font-medium uppercase tracking-wider text-center py-1 border-t border-slate-200/60 flex items-center justify-between">
          <span className="flex-1 text-center">{shipment.docFooterText}</span>
          {shipment.docShowPageNumber && (
            <span className="text-slate-400 font-mono text-[9px] shrink-0 pl-2">Hal. 1/1</span>
          )}
        </div>
      )}
    </div>
  );
}

// --------------------------------------------------------------------------
// Official Stamp & Signature Component
// --------------------------------------------------------------------------
function OfficialStampAndSignature({
  exporterName,
  signatoryName = "Muhajirin Fatona",
  role = "Export Director",
  isId = false,
  shipment,
  onOpenSignatureModal,
}: {
  exporterName: string;
  signatoryName?: string;
  role?: string;
  showStamp?: boolean;
  isId?: boolean;
  shipment?: Shipment;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
}) {
  const displayRole = isId
    ? role === "Export Director"
      ? "Direktur Ekspor"
      : role === "Logistics & Export Manager"
        ? "Manajer Logistik & Ekspor"
        : role
    : role;

  const hasSignature = !!shipment?.sellerSignatureImage;
  const includeStamp = shipment?.includeOfficialStamp ?? true;
  const stampColor = shipment?.officialStampColor || "red";

  return (
    <div className="official-sig-block">
      <span className="sig-signed-for">
        {isId ? "Ditandatangani untuk dan atas nama:" : "Signed for and on behalf of:"}
      </span>
      <b className="sig-company-name">{exporterName}</b>
      <div className="sig-canvas-zone">
        {hasSignature ? (
          <div className="sig-rendered-wrap">
            <img
              src={shipment.sellerSignatureImage}
              alt="Digital Signature"
              className="doc-rendered-signature"
            />
            {includeStamp && (
              <div className={`doc-seal-overlay seal-${stampColor}`} title="Stempel Digital Resmi Validated">
                <div className="seal-circle-outer">
                  <div className="seal-circle-inner">
                    <span className="seal-txt-top">★ PT. INDICO EXPORT ★</span>
                    <span className="seal-txt-star">★ VALIDATED ★</span>
                    <span className="seal-txt-sub">OFFICIAL SEAL</span>
                    <span className="seal-txt-bot">INDONESIA</span>
                  </div>
                </div>
              </div>
            )}
            <div className="sig-verify-badge">
              <span className="sig-verify-check">✓</span>
              <span>Terverifikasi Digital ({shipment.sellerSignatureDate || "2026"})</span>
            </div>
            {onOpenSignatureModal && (
              <button
                type="button"
                className="sig-edit-hover-btn"
                onClick={() => onOpenSignatureModal("seller")}
                title="Ganti atau perbarui tanda tangan digital"
              >
                Ubah Tanda Tangan
              </button>
            )}
          </div>
        ) : (
          <div className="sig-placeholder-wrap">
            {onOpenSignatureModal ? (
              <button
                type="button"
                className="doc-btn-click-sign"
                onClick={() => onOpenSignatureModal("seller")}
                title="Klik untuk membubuhkan tanda tangan digital & stempel resmi"
              >
                <PenTool size={13} />
                <span>+ Klik Tanda Tangan Digital & Stempel</span>
              </button>
            ) : (
              <div className="sig-box-space" />
            )}
          </div>
        )}
      </div>
      <b className="sig-signatory-name" style={{ fontSize: "10.5pt", lineHeight: 1.25 }}>{signatoryName}</b>
      <span className="sig-signatory-title" style={{ fontSize: "9.5pt", lineHeight: 1.25 }}>{displayRole}</span>
    </div>
  );
}

// --------------------------------------------------------------------------
// INTERACTIVE DOCUMENT TITLE BANNER (RESIZABLE BOX & TABLE STYLE SELECTOR)
// --------------------------------------------------------------------------
function DocTitleBanner({ title, themeColor }: { title: string; themeColor?: string }) {
  const barRef = useRef<HTMLDivElement>(null);
  const h2Ref = useRef<HTMLHeadingElement>(null);
  const [boxPadY, setBoxPadY] = useState<number>(() => {
    const saved = localStorage.getItem("eksporflow_title_box_pady");
    return saved ? Math.max(1, Math.min(20, Number(saved))) : 4;
  });
  const [tableStyle, setTableStyle] = useState<string>(() => {
    return localStorage.getItem("eksporflow_unlk_table_style") || "unlk";
  });
  const [isDraggingHeight, setIsDraggingHeight] = useState(false);

  // Sync saved padding & table style on mount / document switch / theme change
  useEffect(() => {
    const bar = barRef.current;
    if (bar) {
      bar.style.setProperty("padding-top", `${boxPadY}px`, "important");
      bar.style.setProperty("padding-bottom", `${boxPadY}px`, "important");
      if (themeColor) {
        bar.style.setProperty("background-color", themeColor, "important");
        bar.style.setProperty("border-color", themeColor, "important");
      }
    }
    const wrapper = bar?.closest(".unlk-doc-wrapper") || document.querySelector(".unlk-doc-wrapper");
    const form = wrapper?.querySelector(".unlk-trade-form") as HTMLElement | null;
    if (form) {
      form.classList.remove("unlk-style-unlk", "unlk-style-corporate", "unlk-style-soft", "unlk-style-minimal");
      form.classList.add(`unlk-style-${tableStyle}`);
    }
  }, [boxPadY, tableStyle, title, themeColor]);

  const updateBoxHeight = (newPadY: number, notify = false) => {
    const clamped = Math.max(1, Math.min(20, Math.round(newPadY * 2) / 2));
    setBoxPadY(clamped);
    localStorage.setItem("eksporflow_title_box_pady", String(clamped));
    const bar = barRef.current;
    if (bar) {
      bar.style.setProperty("padding-top", `${clamped}px`, "important");
      bar.style.setProperty("padding-bottom", `${clamped}px`, "important");
    }
    if (notify) {
      toast.success(`Tinggi kotak judul diatur ke ${clamped}px`);
    }
  };

  useEffect(() => {
    const handleExtTableStyle = (e: any) => {
      if (e.detail?.styleKey) {
        setTableStyle(e.detail.styleKey);
      }
    };
    const handleExtBoxStyle = (e: any) => {
      if (e.detail) {
        applyTitleBoxStyle(e.detail.bg, e.detail.textColor, e.detail.border);
      }
    };
    const handleExtBoxHeight = (e: any) => {
      if (typeof e.detail?.height === "number") {
        updateBoxHeight(e.detail.height);
      }
    };
    const handleExtSelectText = () => {
      selectTitleText();
    };

    window.addEventListener("eksporflow:table-style-change", handleExtTableStyle);
    window.addEventListener("eksporflow:title-box-style", handleExtBoxStyle);
    window.addEventListener("eksporflow:title-box-height", handleExtBoxHeight);
    window.addEventListener("eksporflow:select-title-text", handleExtSelectText);

    return () => {
      window.removeEventListener("eksporflow:table-style-change", handleExtTableStyle);
      window.removeEventListener("eksporflow:title-box-style", handleExtBoxStyle);
      window.removeEventListener("eksporflow:title-box-height", handleExtBoxHeight);
      window.removeEventListener("eksporflow:select-title-text", handleExtSelectText);
    };
  }, []);

  const applyDocumentTableStyle = (styleKey: string, label: string) => {
    pushEditorHistory("table-style-change");
    setTableStyle(styleKey);
    localStorage.setItem("eksporflow_unlk_table_style", styleKey);
    document.querySelectorAll<HTMLElement>(".unlk-trade-form").forEach((form) => {
      form.classList.remove("unlk-style-unlk", "unlk-style-corporate", "unlk-style-soft", "unlk-style-minimal");
      form.classList.add(`unlk-style-${styleKey}`);
    });
    window.dispatchEvent(new CustomEvent("eksporflow:table-style-change", { detail: { styleKey } }));
    toast.success(`Jenis tabel diubah ke: ${label}`);
  };

  const handleStartDragHeight = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startPad = boxPadY;
    setIsDraggingHeight(true);

    const onMove = (moveEvent: MouseEvent) => {
      const deltaY = moveEvent.clientY - startY;
      const nextPad = Math.max(1, Math.min(20, Math.round((startPad + deltaY * 0.5) * 2) / 2));
      setBoxPadY(nextPad);
      localStorage.setItem("eksporflow_title_box_pady", String(nextPad));
      const bar = barRef.current;
      if (bar) {
        bar.style.setProperty("padding-top", `${nextPad}px`, "important");
        bar.style.setProperty("padding-bottom", `${nextPad}px`, "important");
      }
    };

    const onUp = () => {
      setIsDraggingHeight(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const selectTitleText = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const h2 = h2Ref.current;
    if (!h2) return;
    const bar = barRef.current;
    if (bar) {
      document.querySelectorAll(".active-doc-box").forEach((el) => el.classList.remove("active-doc-box"));
      bar.classList.add("active-doc-box");
    }
    try {
      const range = document.createRange();
      range.selectNodeContents(h2);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
      saveActiveSelection();
    } catch {
      // ignore
    }
  };

  const applyTitleBoxStyle = (
    bg: string,
    textColor: string,
    border: string,
    borderBottom?: string
  ) => {
    const bar = barRef.current;
    const h2 = h2Ref.current;
    if (!bar || !h2) return;
    pushEditorHistory("title-box-style");
    bar.style.setProperty("background", bg, "important");
    bar.style.setProperty("background-color", bg, "important");
    bar.style.setProperty("border", border, "important");
    if (borderBottom) {
      bar.style.setProperty("border-bottom", borderBottom, "important");
      bar.style.setProperty("border-radius", "0px", "important");
    } else {
      bar.style.setProperty("border-radius", "3px", "important");
    }
    h2.style.setProperty("color", textColor, "important");
    h2.querySelectorAll<HTMLElement>("*").forEach((child) => {
      child.style.setProperty("color", textColor, "important");
    });
    toast.success("Gaya & warna kotak judul diperbarui");
  };

  return (
    <div
      ref={barRef}
      className="doc-title-bar group/titlebar relative"
      style={{
        paddingTop: `${boxPadY}px`,
        paddingBottom: `${boxPadY}px`,
      }}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest(".titlebar-resize-handle")) return;
        if (target === barRef.current && h2Ref.current) {
          selectTitleText();
        }
      }}
    >
      <h2 ref={h2Ref}>{title}</h2>

      {/* Bottom Drag Handle to resize title box height directly */}
      <div
        className={`titlebar-resize-handle no-print opacity-0 group-hover/titlebar:opacity-100 ${isDraggingHeight ? "opacity-100" : ""} transition-opacity duration-150`}
        contentEditable={false}
        onMouseDown={handleStartDragHeight}
        title="Tarik ke atas / bawah untuk mengatur tinggi kotak judul"
        style={{
          position: "absolute",
          left: "50%",
          bottom: "-4px",
          transform: "translateX(-50%)",
          width: "52px",
          height: "7px",
          borderRadius: "999px",
          background: "#2563eb",
          border: "1.5px solid #ffffff",
          cursor: "ns-resize",
          zIndex: 26,
          boxShadow: "0 1px 4px rgba(15, 23, 42, 0.25)",
        }}
      />
    </div>
  );
}

// --------------------------------------------------------------------------
// IncoDocs / UNLK Compact Signature Box (Inside Right Footer Grid — Box 7)
// Microsoft Word Style interactive image box (8 resize handles, free drag move,
// floating pill options on selection, zero layout shift/expansion on document grid)
// --------------------------------------------------------------------------
function UnlkSignatureBox({
  shipment,
  exporterName = "PT. INDICO EXPORT INDONESIA",
  signatoryName = "Muhajirin Fatona",
  signatoryRole = "Export Director",
  onOpenSignatureModal,
  update,
}: {
  shipment?: Shipment;
  exporterName?: string;
  signatoryName?: string;
  signatoryRole?: string;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
}) {
  const hasSignature = !!shipment?.sellerSignatureImage;

  const sigHeight = shipment?.sellerSignatureHeight ?? 48;
  const sigAlign = shipment?.sellerSignatureAlign || "left";
  const sigX = shipment?.sellerSignatureX || 0;
  const sigY = shipment?.sellerSignatureY || 0;

  const [isSelected, setIsSelected] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const [dragMoveOffset, setDragMoveOffset] = useState<{ x: number; y: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Outside click & keyboard listener (Escape to deselect, Delete to remove)
  useEffect(() => {
    if (!isSelected) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsSelected(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsSelected(false);
      } else if ((e.key === "Delete" || e.key === "Backspace") && isSelected && update) {
        const activeTag = (document.activeElement?.tagName || "").toLowerCase();
        if (
          activeTag === "input" ||
          activeTag === "textarea" ||
          (document.activeElement as HTMLElement)?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        update("sellerSignatureImage", "" as any);
        update("sellerSignatureDate", "" as any);
        setIsSelected(false);
        toast.success("Tanda tangan berhasil dihapus.");
      }
    };
    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSelected, update]);

  // Direct Drag Move across Document Canvas (similar to MS Word image repositioning)
  const startDragMove = (e: React.MouseEvent) => {
    if (!update) return;
    if ((e.target as HTMLElement).classList.contains("word-resize-handle")) return;
    if ((e.target as HTMLElement).closest(".word-sig-floating-pill, .no-drag")) return;
    e.preventDefault();
    e.stopPropagation();

    setIsSelected(true);
    setIsMoving(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = sigX;
    const initY = sigY;
    let finalX = initX;
    let finalY = initY;
    let moved = false;

    const onMouseMove = (moveEv: MouseEvent) => {
      const dx = moveEv.clientX - startX;
      const dy = moveEv.clientY - startY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        moved = true;
        finalX = Math.max(-180, Math.min(180, Math.round(initX + dx)));
        finalY = Math.max(-60, Math.min(60, Math.round(initY + dy)));
        setDragMoveOffset({ x: finalX, y: finalY });
      }
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setIsMoving(false);
      setDragMoveOffset(null);
      if (moved) {
        update("sellerSignatureX", finalX);
        update("sellerSignatureY", finalY);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  // 8 Resize Handles (Corner & Edge pulling identical to OfficialLetterhead logo resize)
  const startDragHandle = (
    e: React.MouseEvent,
    handle: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!update || !imgRef.current) return;

    setIsDragging(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const startRect = imgRef.current.getBoundingClientRect();
    const aspectRatio = (startRect.width || 1) / (startRect.height || 1);
    const startH = startRect.height;
    const initX = sigX;
    const initY = sigY;
    let latestH = sigHeight;
    let latestShiftX = 0;
    let latestShiftY = 0;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      let deltaH = 0;
      if (handle === "se") {
        deltaH = (dx / aspectRatio + dy) / 2;
      } else if (handle === "nw") {
        deltaH = (-dx / aspectRatio - dy) / 2;
      } else if (handle === "ne") {
        deltaH = (dx / aspectRatio - dy) / 2;
      } else if (handle === "sw") {
        deltaH = (-dx / aspectRatio + dy) / 2;
      } else if (handle === "e") {
        deltaH = dx / aspectRatio;
      } else if (handle === "w") {
        deltaH = -dx / aspectRatio;
      } else if (handle === "s") {
        deltaH = dy;
      } else if (handle === "n") {
        deltaH = -dy;
      }

      const newH = Math.max(24, Math.min(130, Math.round(startH + deltaH)));
      const deltaHeight = newH - startH;
      const deltaWidth = deltaHeight * aspectRatio;

      let sx = 0;
      let sy = 0;
      if (handle === "nw" || handle === "w" || handle === "sw") {
        sx = -deltaWidth;
      }
      if (handle === "nw" || handle === "n" || handle === "ne") {
        sy = -deltaHeight;
      }

      latestH = newH;
      latestShiftX = Math.round(sx);
      latestShiftY = Math.round(sy);
      setDragHeight(newH);
      setDragMoveOffset({ x: initX + latestShiftX, y: initY + latestShiftY });
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setIsDragging(false);
      setDragHeight(null);
      setDragMoveOffset(null);
      update("sellerSignatureHeight", latestH);
      if (latestShiftX !== 0 || latestShiftY !== 0) {
        update("sellerSignatureX", initX + latestShiftX);
        update("sellerSignatureY", initY + latestShiftY);
      }
      if (typeof window !== "undefined") {
        localStorage.setItem("eksporflow_sig_height", String(latestH));
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const currentH = dragHeight ?? sigHeight;
  const currentX = dragMoveOffset !== null ? dragMoveOffset.x : sigX;
  const currentY = dragMoveOffset !== null ? dragMoveOffset.y : sigY;

  return (
    <div
      className="unlk-sig-inner"
      style={{
        width: "100%",
        flex: "1 1 auto",
        position: "relative",
        minHeight: "52px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: sigAlign === "center" ? "center" : sigAlign === "right" ? "flex-end" : "flex-start",
        padding: "2px 0 0 0",
      }}
    >
      {hasSignature ? (
        <div
          ref={containerRef}
          className={`sig-interactive-wrap ${isSelected ? "word-image-selected" : ""}`}
          contentEditable={false}
          style={{
            display: "inline-flex",
            flexDirection: "column",
            alignItems: sigAlign === "center" ? "center" : sigAlign === "right" ? "flex-end" : "flex-start",
            position: "relative",
            transform: `translate(${currentX}px, ${currentY}px)`,
            outline: isSelected ? "1.5px solid #2563eb" : undefined,
            outlineOffset: "2px",
            cursor: isMoving ? "grabbing" : "grab",
            userSelect: "none",
            transition: isDragging || isMoving ? "none" : "transform 0.1s ease",
          }}
          onMouseDown={startDragMove}
          onClick={(e) => {
            e.stopPropagation();
            setIsSelected(true);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (update) {
              update("sellerSignatureHeight", 48);
              update("sellerSignatureX", 0);
              update("sellerSignatureY", 0);
              update("sellerSignatureAlign", "left");
              toast.success("Ukuran & posisi tanda tangan di-reset ke standar");
            }
          }}
          title="Klik tanda tangan untuk memilih & mengatur ukuran (tarik titik sudut), atau geser posisi bebas (seperti di Microsoft Word)"
        >
          <img
            ref={imgRef}
            src={shipment.sellerSignatureImage}
            alt="Digital Signature"
            className="doc-rendered-signature"
            draggable={false}
            style={{
              height: `${currentH}px`,
              maxHeight: "140px",
              width: "auto",
              objectFit: "contain",
              display: "block",
              transition: isDragging || isMoving ? "none" : "height 0.12s ease",
              filter: isMoving ? "drop-shadow(0 4px 8px rgba(37, 99, 235, 0.35))" : undefined,
              pointerEvents: isDragging ? "none" : "auto",
            }}
          />

          <div className="sig-verify-badge no-print" style={{ fontSize: "8.5px", marginTop: "2px" }}>
            <span className="sig-verify-check">✓</span>
            <span>Verified ({shipment.sellerSignatureDate || "8 Nov 2026"})</span>
          </div>

          {/* Floating Word-style Action Pill (Zero document flow space, only visible when selected) */}
          {isSelected && (
            <div
              className="word-sig-floating-pill no-print"
              contentEditable={false}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: "absolute",
                top: "-34px",
                left: sigAlign === "right" ? "auto" : "0",
                right: sigAlign === "right" ? "0" : "auto",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "3px 7px",
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                borderRadius: "6px",
                boxShadow: "0 4px 14px rgba(15, 23, 42, 0.16)",
                fontSize: "9px",
                zIndex: 45,
                whiteSpace: "nowrap",
              }}
            >
              {/* Align options */}
              <div style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (update) {
                      update("sellerSignatureAlign", "left");
                      update("sellerSignatureX", 0);
                    }
                  }}
                  style={{
                    padding: "1.5px 5px",
                    borderRadius: "3px",
                    border: sigAlign === "left" && sigX === 0 ? "1px solid #2563eb" : "1px solid #e2e8f0",
                    background: sigAlign === "left" && sigX === 0 ? "#eff6ff" : "#ffffff",
                    color: sigAlign === "left" && sigX === 0 ? "#1d4ed8" : "#475569",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  title="Ratakan Kiri"
                >
                  Kiri
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (update) {
                      update("sellerSignatureAlign", "center");
                      update("sellerSignatureX", 0);
                    }
                  }}
                  style={{
                    padding: "1.5px 5px",
                    borderRadius: "3px",
                    border: sigAlign === "center" && sigX === 0 ? "1px solid #2563eb" : "1px solid #e2e8f0",
                    background: sigAlign === "center" && sigX === 0 ? "#eff6ff" : "#ffffff",
                    color: sigAlign === "center" && sigX === 0 ? "#1d4ed8" : "#475569",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  title="Ratakan Tengah"
                >
                  Tengah
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (update) {
                      update("sellerSignatureAlign", "right");
                      update("sellerSignatureX", 0);
                    }
                  }}
                  style={{
                    padding: "1.5px 5px",
                    borderRadius: "3px",
                    border: sigAlign === "right" && sigX === 0 ? "1px solid #2563eb" : "1px solid #e2e8f0",
                    background: sigAlign === "right" && sigX === 0 ? "#eff6ff" : "#ffffff",
                    color: sigAlign === "right" && sigX === 0 ? "#1d4ed8" : "#475569",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  title="Ratakan Kanan"
                >
                  Kanan
                </button>
              </div>

              <div style={{ width: "1px", height: "14px", background: "#cbd5e1", margin: "0 2px" }} />

              {/* Height adjustment */}
              <div style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = Math.max(24, currentH - 4);
                    if (update) update("sellerSignatureHeight", next);
                    if (typeof window !== "undefined") localStorage.setItem("eksporflow_sig_height", String(next));
                  }}
                  style={{
                    width: "16px",
                    height: "17px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    borderRadius: "3px",
                    cursor: "pointer",
                    fontWeight: 700,
                    color: "#334155",
                    padding: 0,
                  }}
                  title="Perkecil tinggi tanda tangan (-4px)"
                >
                  −
                </button>
                <span style={{ fontWeight: 700, color: "#0f172a", minWidth: "26px", textAlign: "center" }}>
                  {currentH}px
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = Math.min(130, currentH + 4);
                    if (update) update("sellerSignatureHeight", next);
                    if (typeof window !== "undefined") localStorage.setItem("eksporflow_sig_height", String(next));
                  }}
                  style={{
                    width: "16px",
                    height: "17px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    borderRadius: "3px",
                    cursor: "pointer",
                    fontWeight: 700,
                    color: "#334155",
                    padding: 0,
                  }}
                  title="Perbesar tinggi tanda tangan (+4px)"
                >
                  +
                </button>
              </div>

              <div style={{ width: "1px", height: "14px", background: "#cbd5e1", margin: "0 2px" }} />

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (update) {
                    update("sellerSignatureAlign", "left");
                    update("sellerSignatureX", 0);
                    update("sellerSignatureY", 0);
                    update("sellerSignatureHeight", 48);
                    toast.success("Ukuran & posisi tanda tangan di-reset ke standar");
                  }
                }}
                style={{
                  padding: "1.5px 5px",
                  borderRadius: "3px",
                  border: "1px solid #e2e8f0",
                  background: "#ffffff",
                  color: "#64748b",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                title="Reset ke posisi & ukuran standar"
              >
                Reset
              </button>

              {onOpenSignatureModal && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSignatureModal("seller");
                  }}
                  style={{
                    padding: "1.5px 6px",
                    borderRadius: "3px",
                    border: "1px solid #bfdbfe",
                    background: "#eff6ff",
                    color: "#1d4ed8",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  title="Ganti tanda tangan"
                >
                  Ganti
                </button>
              )}

              {update && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    update("sellerSignatureImage", "" as any);
                    update("sellerSignatureDate", "" as any);
                    setIsSelected(false);
                    toast.success("Tanda tangan berhasil dihapus.");
                  }}
                  style={{
                    padding: "1.5px 5px",
                    borderRadius: "3px",
                    border: "1px solid #fecaca",
                    background: "#fef2f2",
                    color: "#dc2626",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  title="Hapus tanda tangan"
                >
                  Hapus
                </button>
              )}
            </div>
          )}

          {/* 8 Resize Handles (NW, N, NE, E, SE, S, SW, W) */}
          {isSelected && (
            <>
              <div
                className="word-resize-handle no-print"
                style={{ top: "-5px", left: "-5px", cursor: "nwse-resize" }}
                onMouseDown={(e) => startDragHandle(e, "nw")}
                title="Tarik sudut kiri-atas"
              />
              <div
                className="word-resize-handle no-print"
                style={{ top: "-5px", left: "calc(50% - 4.5px)", cursor: "ns-resize" }}
                onMouseDown={(e) => startDragHandle(e, "n")}
                title="Tarik sisi atas"
              />
              <div
                className="word-resize-handle no-print"
                style={{ top: "-5px", right: "-5px", cursor: "nesw-resize" }}
                onMouseDown={(e) => startDragHandle(e, "ne")}
                title="Tarik sudut kanan-atas"
              />
              <div
                className="word-resize-handle no-print"
                style={{ top: "calc(50% - 4.5px)", right: "-5px", cursor: "ew-resize" }}
                onMouseDown={(e) => startDragHandle(e, "e")}
                title="Tarik sisi kanan"
              />
              <div
                className="word-resize-handle no-print"
                style={{ bottom: "-5px", right: "-5px", cursor: "nwse-resize" }}
                onMouseDown={(e) => startDragHandle(e, "se")}
                title="Tarik sudut kanan-bawah"
              />
              <div
                className="word-resize-handle no-print"
                style={{ bottom: "-5px", left: "calc(50% - 4.5px)", cursor: "ns-resize" }}
                onMouseDown={(e) => startDragHandle(e, "s")}
                title="Tarik sisi bawah"
              />
              <div
                className="word-resize-handle no-print"
                style={{ bottom: "-5px", left: "-5px", cursor: "nesw-resize" }}
                onMouseDown={(e) => startDragHandle(e, "sw")}
                title="Tarik sudut kiri-bawah"
              />
              <div
                className="word-resize-handle no-print"
                style={{ top: "calc(50% - 4.5px)", left: "-5px", cursor: "ew-resize" }}
                onMouseDown={(e) => startDragHandle(e, "w")}
                title="Tarik sisi kiri"
              />

              {isDragging && (
                <div
                  className="word-resize-tooltip no-print"
                  contentEditable={false}
                  style={{
                    position: "absolute",
                    bottom: "-24px",
                    left: "50%",
                    transform: "translateX(-50%)",
                    background: "rgba(15, 23, 42, 0.9)",
                    color: "#ffffff",
                    padding: "2px 7px",
                    borderRadius: "4px",
                    fontSize: "9.5px",
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    pointerEvents: "none",
                    zIndex: 45,
                    boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
                  }}
                >
                  {currentH}px
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div
          className="sig-placeholder-wrap"
          style={{
            minHeight: "44px",
            width: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
            position: "relative",
          }}
        >
          {onOpenSignatureModal ? (
            <button
              type="button"
              className="doc-btn-click-sign no-print"
              onClick={() => onOpenSignatureModal("seller")}
              title="Pasang tanda tangan digital & stempel resmi eksportir"
            >
              <PenTool size={12} />
              <span>+ Tanda Tangan Eksportir</span>
            </button>
          ) : null}
        </div>
      )}

      {/* Signatory Name & Role directly underneath signature (Gambar 2 format) */}
      <div
        className="sig-signatory-info mt-1 pt-1"
        style={{
          borderTop: hasSignature ? "1px solid #cbd5e1" : "none",
          textAlign: "left",
          width: "100%",
        }}
      >
        <b
          className="sig-name text-slate-900 block font-bold"
        >
          {signatoryName || "Muhajirin Fatona"}
        </b>
        <span
          className="sig-sub text-slate-600 block font-medium"
        >
          {signatoryRole || "Export Director"}
        </span>
      </div>
    </div>
  );
}

function getBuyerBrandMark(buyerName: string): string {
  const clean = (buyerName || "").replace(/\s+(LLC|L\.L\.C\.|PT|INC|LTD|CORP|CO|GMBH|BV)\.?$/i, "").trim();
  const words = clean.split(/\s+/);
  if (words.length >= 2 && words[0].toUpperCase() === "AL") {
    return `${words[0]} ${words[1]}`.toUpperCase();
  }
  return (words.slice(0, 2).join(" ") || "AL BARAKAH").toUpperCase();
}

// --------------------------------------------------------------------------
// --------------------------------------------------------------------------
// 0. INTRODUCTION LETTER (SURAT PERKENALAN / PROMOSI) — CLASSIC TRADE LETTER
// --------------------------------------------------------------------------
function IntroductionLetterDoc({
  shipment,
  exporterName,
  buyerName,
  buyerAddress,
  buyerCountry,
  buyerPicName,
  buyerPicRole,
  signatoryName,
  signatoryRole,
  paymentTerms,
  pol,
  pod,
  productName,
  hsCode,
  isId = false,
  onOpenSignatureModal,
}: {
  shipment: Shipment;
  exporterName: string;
  buyerName: string;
  buyerAddress: string;
  buyerCountry: string;
  buyerPicName?: string;
  buyerPicRole?: string;
  signatoryName?: string;
  signatoryRole?: string;
  paymentTerms?: string;
  pol: string;
  pod: string;
  incoterm: string;
  currency: string;
  productName: string;
  hsCode: string;
  bagsCount: number;
  netWeightMT: number;
  unitPricePerMT: number;
  totalAmount: number;
  isId?: boolean;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
}) {
  const sigFull = signatoryName || "Export Manager";
  const sigRoleText = signatoryRole || (isId ? "Manajer Ekspor" : "Export Manager");
  const fullBuyerAddress =
    buyerCountry && !buyerAddress.toLowerCase().includes(buyerCountry.toLowerCase())
      ? `${buyerAddress ? `${buyerAddress}, ` : ""}${buyerCountry}`
      : buyerAddress || pod;
  const issueDate = new Date().toLocaleDateString(isId ? "id-ID" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const docNo = getDocumentNumber("Introduction Letter", isId);
  const exporterCity = pol || "Indonesia";
  const tradeTerms = paymentTerms || "Irrevocable L/C at Sight / T/T";

  return (
    <div className="doc-content-wrapper" style={{ padding: "8px 6px", color: "#1e293b", lineHeight: 1.65 }}>
      {/* Clean Contact Line below Official Letterhead */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          fontSize: "8.5pt",
          color: "#475569",
          borderBottom: "1px solid #cbd5e1",
          paddingBottom: "6px",
          marginBottom: "18px",
        }}
      >
        <span style={{ whiteSpace: "nowrap", flexShrink: 0 }}>Ref: {docNo}</span>
        <span style={{ textAlign: "right" }}>
          {shipment.exporterContact || "Tel: +62 812-3456-7890 | Email: official@indicoexport.com"}
        </span>
      </div>

      {/* Recipient (Left) & Date (Right) */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          fontSize: "9.8pt",
          marginBottom: "18px",
        }}
      >
        <div>
          <div style={{ fontWeight: 700, color: "#0f172a" }}>
            {buyerPicName || buyerName || (isId ? "Calon Mitra Importir" : "Purchasing Director")}
          </div>
          {buyerPicName && buyerName && <div>{buyerName}</div>}
          <div>{fullBuyerAddress}</div>
          {buyerPicRole && <div style={{ color: "#475569", fontSize: "9pt" }}>{buyerPicRole}</div>}
        </div>
        <div style={{ fontWeight: 500, color: "#0f172a", whiteSpace: "nowrap" }}>{issueDate}</div>
      </div>

      {/* Salutation */}
      <div style={{ fontSize: "10pt", marginBottom: "12px", fontWeight: 500, color: "#0f172a" }}>
        {buyerPicName ? `Dear ${buyerPicName},` : isId ? "Dengan hormat," : "Dear Sir/Madam,"}
      </div>

      {/* 4 Classic Paragraphs (matching Trade Introduction Letter style) */}
      <div style={{ display: "flex", flexDirection: "column", gap: "11px", fontSize: "9.8pt" }}>
        <p style={{ margin: 0 }}>
          {isId
            ? `Dengan senang hati kami memperkenalkan perusahaan kami, ${exporterName}, produsen sekaligus eksportir asal Indonesia untuk komoditas ${productName} (HS Code: ${hsCode}) dengan kualitas ekspor terbaik dan konsisten.`
            : `We are glad to introduce our company, ${exporterName}, producing and exporting ${productName} (HS Code: ${hsCode}) with high quality and consistent export-grade specifications.`}
        </p>
        <p style={{ margin: 0 }}>
          {isId
            ? `Bersama surat ini kami lampirkan rincian spesifikasi produk dan ketentuan komersial terbaru kami untuk Bapak/Ibu tinjau. Di dalamnya terdapat informasi pilihan mutu, pengemasan (${shipment.packageType || "kemasan standar ekspor"}, ${shipment.containerType || "40HC"}), serta syarat pembayaran (${tradeTerms}).`
            : `We are pleased to enclose our product catalogue and specification sheet for your perusal. Inside, you will find our latest grading options, seaworthy export packaging (${shipment.packageType || "export standard packaging"}, ${shipment.containerType || "40HC"}), and standard commercial terms (${tradeTerms}).`}
        </p>
        <p style={{ margin: 0 }}>
          {isId
            ? `Apabila suatu saat Bapak/Ibu berkunjung ke Indonesia (${exporterCity}), kami mengundang Anda untuk meninjau fasilitas produksi kami secara langsung guna melihat bahan baku pilihan dan proses pengerjaan produk kami. Kami juga siap mengirimkan sampel evaluasi beserta Certificate of Analysis (CoA).`
            : `May we suggest that the next time you are in Indonesia (${exporterCity}), you allow us to show you around our factory, where you would see for yourself the high-quality materials and workmanship put into our products. We can also arrange evaluation samples and our Certificate of Analysis (CoA) anytime.`}
        </p>
        <p style={{ margin: 0 }}>
          {isId
            ? "Apabila kami dapat membantu kebutuhan pasokan atau informasi produk lebih lanjut, silakan hubungi kami kapan saja."
            : "If we can be of service in any way, you may rest assured of our keen interest and prompt assistance."}
        </p>
      </div>

      {/* Sign-off */}
      <div
        style={{ marginTop: "22px", cursor: onOpenSignatureModal ? "pointer" : "default" }}
        onClick={() => onOpenSignatureModal?.("seller")}
        title={isId ? "Klik untuk atur tanda tangan digital" : "Click to configure digital signature"}
      >
        <div style={{ fontSize: "9.8pt", color: "#1e293b", marginBottom: "8px" }}>
          {isId ? "Hormat kami," : "Yours faithfully,"}
        </div>
        {shipment.sellerSignatureImage ? (
          <img
            src={shipment.sellerSignatureImage}
            alt="Signature"
            style={{ height: `${shipment.sellerSignatureHeight || 46}px`, objectFit: "contain", marginBottom: "4px" }}
          />
        ) : (
          <div style={{ height: "38px" }} />
        )}
        <div style={{ fontWeight: 700, fontSize: "10pt", color: "#0f172a" }}>{sigFull}</div>
        <div style={{ fontSize: "9pt", color: "#475569" }}>{sigRoleText}</div>
        <div style={{ fontSize: "9pt", color: "#475569" }}>{exporterName}</div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// 0b. QUOTATION / OFFERSHEET COMPONENT — CLASSIC EXPORT OFFERSHEET FORMAT
// --------------------------------------------------------------------------
function QuotationOffersheetDoc({
  shipment,
  exporterName,
  buyerName,
  buyerAddress,
  buyerCountry,
  buyerPicName,
  signatoryName,
  signatoryRole,
  paymentTerms,
  pol,
  pod,
  incoterm,
  currency,
  productName,
  hsCode,
  bagsCount,
  netWeightMT,
  totalAmount,
  pricing,
  isId = false,
  onOpenSignatureModal,
}: {
  shipment: Shipment;
  exporterName: string;
  buyerName: string;
  buyerAddress: string;
  buyerCountry: string;
  buyerPicName?: string;
  buyerPicRole?: string;
  signatoryName?: string;
  signatoryRole?: string;
  paymentTerms?: string;
  pol: string;
  pod: string;
  incoterm: string;
  currency: string;
  productName: string;
  hsCode: string;
  bagsCount: number;
  netWeightMT: number;
  totalAmount: number;
  pricing: Pricing;
  isId?: boolean;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
}) {
  const sigFull = signatoryName || "Export Manager";
  const sigRoleText = signatoryRole || (isId ? "Manajer Ekspor" : "Export Manager");
  const fullBuyerAddress =
    buyerCountry && !buyerAddress.toLowerCase().includes(buyerCountry.toLowerCase())
      ? `${buyerAddress ? `${buyerAddress}, ` : ""}${buyerCountry}`
      : buyerAddress || pod;
  const issueDate = new Date().toLocaleDateString(isId ? "id-ID" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const docNo = getDocumentNumber("Quotation", isId);
  const items =
    shipment.lineItems && shipment.lineItems.length > 0
      ? shipment.lineItems
      : [
          {
            id: "1",
            description: productName,
            hsCode,
            quantity: bagsCount || shipment.quantity || 100,
            unit: shipment.unit || "Pcs",
            unitPrice: shipment.unitPrice || (bagsCount > 0 ? totalAmount / bagsCount : 0),
          },
        ];

  const fobScenario = pricing.scenarios.find((s) => s.term === "FOB");
  const fobValue = fobScenario?.offer || pricing.goods || items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  const insuranceAmt = shipment.insurance || 0;
  const freightAmt = shipment.freight || 0;

  return (
    <div className="doc-content-wrapper" style={{ padding: "6px 6px", color: "#1e293b", lineHeight: 1.55 }}>
      {/* Clean Contact & Ref Line below Official Letterhead */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          fontSize: "8.5pt",
          color: "#475569",
          borderBottom: "1px solid #cbd5e1",
          paddingBottom: "6px",
          marginBottom: "14px",
        }}
      >
        <span style={{ whiteSpace: "nowrap", flexShrink: 0 }}>Ref: {docNo}</span>
        <span style={{ textAlign: "right" }}>
          {shipment.exporterContact || "Tel: +62 812-3456-7890 | Email: official@indicoexport.com"}
        </span>
      </div>

      {/* Recipient (Left) + Date (Right) */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          fontSize: "9.5pt",
          marginBottom: "14px",
        }}
      >
        <div>
          <div style={{ fontWeight: 700, color: "#0f172a" }}>{buyerPicName || buyerName}</div>
          {buyerPicName && <div>{buyerName}</div>}
          <div>{fullBuyerAddress}</div>
        </div>
        <div style={{ fontWeight: 500, color: "#0f172a", whiteSpace: "nowrap" }}>{issueDate}</div>
      </div>

      {/* Salutation & Intro */}
      <div style={{ fontSize: "9.5pt", marginBottom: "10px" }}>
        <div style={{ marginBottom: "6px", fontWeight: 500, color: "#0f172a" }}>
          {buyerPicName ? `Dear ${buyerPicName},` : isId ? "Dengan hormat," : "Dear Sir/Madam,"}
        </div>
        <p style={{ margin: 0 }}>
          {isId
            ? "Terima kasih atas permintaan penawaran Bapak/Ibu. Dengan senang hati kami ajukan penawaran harga (Offersheet / Quotation) untuk rincian barang berikut:"
            : "Many thanks for your enquiry. We are pleased to quote you the following price for:"}
        </p>
      </div>

      {/* Offersheet Items Table */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9pt", marginBottom: "12px" }}>
        <thead>
          <tr style={{ borderTop: "1.5px solid #0f2942", borderBottom: "1px solid #0f2942", color: "#0f2942" }}>
            <th style={{ textAlign: "left", padding: "5px 6px", width: "9%" }}>{isId ? "No." : "Item No."}</th>
            <th style={{ textAlign: "left", padding: "5px 6px" }}>{isId ? "Uraian Barang" : "Description of Goods"}</th>
            <th style={{ textAlign: "right", padding: "5px 6px", width: "16%" }}>{isId ? "Kuantitas" : "Quantity"}</th>
            <th style={{ textAlign: "right", padding: "5px 6px", width: "18%" }}>{isId ? "Harga Satuan" : "Unit Price"}</th>
            <th style={{ textAlign: "right", padding: "5px 6px", width: "18%" }}>{isId ? "Total Harga" : "Total Price"}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => (
            <tr key={item.id || idx} style={{ borderBottom: "1px solid #e2e8f0" }}>
              <td style={{ padding: "5px 6px" }}>{idx + 1}.</td>
              <td style={{ padding: "5px 6px", fontWeight: 500 }}>
                {item.description}
                {item.hsCode ? <span style={{ color: "#64748b", fontSize: "8pt" }}> (HS {item.hsCode})</span> : null}
              </td>
              <td style={{ textAlign: "right", padding: "5px 6px" }}>
                {formatNumber(item.quantity)} {item.unit || shipment.unit || "Pcs"}
              </td>
              <td style={{ textAlign: "right", padding: "5px 6px" }}>{formatMoney(item.unitPrice, currency)}</td>
              <td style={{ textAlign: "right", padding: "5px 6px", fontWeight: 600 }}>
                {formatMoney(item.quantity * item.unitPrice, currency)}
              </td>
            </tr>
          ))}
          <tr style={{ borderTop: "1px solid #94a3b8", borderBottom: "1.5px solid #0f2942", fontWeight: 700, color: "#0f172a" }}>
            <td colSpan={4} style={{ textAlign: "right", padding: "6px" }}>
              Total FOB {pol}
            </td>
            <td style={{ textAlign: "right", padding: "6px" }}>{formatMoney(fobValue, currency)}</td>
          </tr>
        </tbody>
      </table>

      {/* Colon-aligned Commercial Terms Block */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9pt", marginBottom: "14px" }}>
        <tbody>
          <tr>
            <td style={{ width: "16%", fontWeight: 700, verticalAlign: "top", padding: "3px 4px 3px 0", color: "#0f2942" }}>
              {isId ? "Harga" : "Price"}
            </td>
            <td style={{ width: "2%", fontWeight: 700, verticalAlign: "top", padding: "3px 4px" }}>:</td>
            <td style={{ padding: "3px 0" }}>
              <table style={{ width: "68%", borderCollapse: "collapse", fontSize: "8.8pt" }}>
                <tbody>
                  <tr>
                    <td>FOB {pol}</td>
                    <td style={{ textAlign: "right" }}>{formatMoney(fobValue, currency)}</td>
                  </tr>
                  {insuranceAmt > 0 && (
                    <tr>
                      <td>{isId ? "Asuransi" : "Insurance"}</td>
                      <td style={{ textAlign: "right" }}>{formatMoney(insuranceAmt, currency)}</td>
                    </tr>
                  )}
                  {freightAmt > 0 && (
                    <tr>
                      <td>
                        {isId ? "Freight ke" : "Freight to"} {pod}
                      </td>
                      <td style={{ textAlign: "right", borderBottom: "1px solid #334155" }}>
                        {formatMoney(freightAmt, currency)}
                      </td>
                    </tr>
                  )}
                  <tr style={{ fontWeight: 700, color: "#0f172a" }}>
                    <td style={{ paddingTop: "2px" }}>
                      {incoterm} {pod}
                    </td>
                    <td style={{ textAlign: "right", paddingTop: "2px" }}>{formatMoney(totalAmount, currency)}</td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: 700, verticalAlign: "top", padding: "4px 4px 4px 0", color: "#0f2942" }}>
              {isId ? "Kemasan" : "Packing"}
            </td>
            <td style={{ fontWeight: 700, verticalAlign: "top", padding: "4px" }}>:</td>
            <td style={{ padding: "4px 0" }}>
              {formatNumber(bagsCount)} units packed in {shipment.packageType || "export seaworthy cartons"} (Est. Net Weight{" "}
              {formatNumber(netWeightMT, 2)} MT).
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: 700, verticalAlign: "top", padding: "4px 4px 4px 0", color: "#0f2942" }}>
              {isId ? "Pengapalan" : "Shipment"}
            </td>
            <td style={{ fontWeight: 700, verticalAlign: "top", padding: "4px" }}>:</td>
            <td style={{ padding: "4px 0" }}>
              <div>
                {isId
                  ? `14–21 hari kerja setelah konfirmasi. Muat kontainer via laut (${shipment.containerType || "40HC"}).`
                  : `14–21 working days upon order confirmation. The cargo will be shipped in container (${shipment.containerType || "40HC"}) by sea.`}
              </div>
              <div>
                {isId
                  ? "Pengapalan parsial tidak diizinkan (Partial shipment is prohibited). Transhipment diizinkan sesuai rute pelayaran."
                  : "Partial shipment is prohibited. Transhipment is allowed."}
              </div>
            </td>
          </tr>
          <tr>
            <td style={{ fontWeight: 700, verticalAlign: "top", padding: "4px 4px 4px 0", color: "#0f2942" }}>
              {isId ? "Pembayaran" : "Payment"}
            </td>
            <td style={{ fontWeight: 700, verticalAlign: "top", padding: "4px" }}>:</td>
            <td style={{ padding: "4px 0", fontWeight: 500 }}>{paymentTerms}</td>
          </tr>
        </tbody>
      </table>

      {/* Closing & Signature */}
      <div style={{ fontSize: "9.5pt", marginBottom: "14px" }}>
        {isId
          ? "Kami menantikan pesanan berharga dari Bapak/Ibu dan senantiasa siap membantu."
          : "Looking forward to your valued order, meanwhile we remain,"}
      </div>

      <div
        style={{ cursor: onOpenSignatureModal ? "pointer" : "default" }}
        onClick={() => onOpenSignatureModal?.("seller")}
        title={isId ? "Klik untuk atur tanda tangan digital" : "Click to configure digital signature"}
      >
        <div style={{ fontSize: "9.5pt", marginBottom: "6px" }}>
          {isId ? "Hormat kami," : "Yours faithfully,"}
        </div>
        {shipment.sellerSignatureImage ? (
          <img
            src={shipment.sellerSignatureImage}
            alt="Signature"
            style={{ height: `${shipment.sellerSignatureHeight || 44}px`, objectFit: "contain", marginBottom: "4px" }}
          />
        ) : (
          <div style={{ height: "34px" }} />
        )}
        <div style={{ fontWeight: 700, fontSize: "9.8pt", color: "#0f172a" }}>{exporterName.toUpperCase()}</div>
        <div style={{ fontSize: "8.8pt", color: "#475569" }}>
          {sigFull} · {sigRoleText}
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// 1. PROFORMA INVOICE (PI) COMPONENT — INCODOCS / UNLK SINGLE-PAGE FORMAT
// --------------------------------------------------------------------------
function ProformaInvoiceDoc({
  shipment,
  exporterName,
  buyerName,
  buyerAddress,
  buyerCountry,
  buyerPicName,
  buyerPicRole,
  buyerPhone,
  buyerEmail,
  signatoryName,
  signatoryRole,
  poNumber,
  bankName,
  bankAccountNo,
  bankSwift,
  paymentTerms,
  pol,
  pod,
  incoterm,
  currency,
  productName,
  hsCode,
  bagsCount,
  netWeightMT,
  unitPricePerMT,
  totalAmount,
  amountInWords,
  isId = false,
  onOpenSignatureModal,
  update,
}: {
  shipment: Shipment;
  exporterName: string;
  buyerName: string;
  buyerAddress: string;
  buyerCountry: string;
  buyerPicName?: string;
  buyerPicRole?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  signatoryName?: string;
  signatoryRole?: string;
  poNumber?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankSwift?: string;
  paymentTerms?: string;
  pol: string;
  pod: string;
  incoterm: string;
  currency: string;
  productName: string;
  hsCode: string;
  bagsCount: number;
  netWeightMT: number;
  unitPricePerMT: number;
  totalAmount: number;
  amountInWords: string;
  isId?: boolean;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
}) {
  const fullBuyerAddress =
    buyerCountry && !buyerAddress.toLowerCase().includes(buyerCountry.toLowerCase())
      ? `${buyerAddress}, ${buyerCountry}`
      : buyerAddress;

  const hasTopLetterhead = ((shipment?.letterheadMode as string) || "standard") !== "hidden";
  const sigFull = signatoryName || "Muhajirin Fatona";
  const sigRoleText = signatoryRole || (isId ? "Direktur Ekspor" : "Export Director");
  const netWeightKgs = netWeightMT * 1000;
  const grossWeightKgs = bagsCount * 20.25;

  return (
    <div className="doc-content-wrapper unlk-doc-wrapper">
      <DocTitleBanner
        title={isId ? "FAKTUR PROFORMA (PROFORMA INVOICE)" : "PROFORMA INVOICE"}
        themeColor={shipment?.letterheadLayout === "geometric" ? shipment?.letterheadDividerColor : undefined}
      />

      <div className="unlk-trade-form">
        {/* ROW 1: Seller (Left 50%) | Invoice No/Date + Buyer Ref/Due Date (Right 50%) */}
        <div className="unlk-row-50-50">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Penjual / Eksportir (Seller)" : "Seller"}</div>
            <div className="unlk-val-bold">{exporterName}</div>
            <div className="unlk-val">
              Jl. Adiyaksa Baru No. 1B, Kec. Panakkukang, Kota Makassar, Sulawesi Selatan 90231 – Indonesia
            </div>
            <div className="unlk-val">
              Tel: +62 812-3456-7890 | Email: official@indicoexport.com
            </div>
            <div className="unlk-val" style={{ color: "#334155", fontWeight: 600, marginTop: "2px" }}>
              {isId ? "Narahubung:" : "Contact Person:"} {sigFull} ({sigRoleText})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">
                  {isId ? "Nomor Faktur (Invoice No)" : "Invoice Number"}
                </div>
                <div className="unlk-val-bold">PI/IEI-DXB/X/2026/001</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Tanggal Penerbitan" : "Issue Date"}</div>
                <div className="unlk-val-bold">08 Nov 2026</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Referensi Pembeli (Buyer Ref)" : "Buyer Reference"}</div>
                <div className="unlk-val-bold">{poNumber || shipment.poNumber || "ABF/LOI/2026/108"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Masa Berlaku / Jatuh Tempo" : "Validity / Due Date"}</div>
                <div className="unlk-val-bold">{isId ? "22 Nov 2026 (14 Hari)" : "22 Nov 2026 (14 Days)"}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 2: Buyer (Left 50%) | Dispatch & Delivery Schedule (Right 50%) */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Pembeli / Penerima Barang (Buyer / Consignee)" : "Buyer / Consignee"}</div>
            <div className="unlk-val-bold">{buyerName}</div>
            <div className="unlk-val">{fullBuyerAddress}</div>
            <div className="unlk-val">
              Tel: {buyerPhone || "+971 4 223 4567"} | Email: {buyerEmail || "procurement@albarakahfoods.ae"}
            </div>
            <div className="unlk-val">
              {isId ? "U.p. (Attn):" : "Attn:"} {buyerPicName || "Mr. Tariq Al-Mansoor"} ({buyerPicRole || (isId ? "Direktur Pengadaan" : "Procurement Director")})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Metode Pengiriman" : "Method of Dispatch"}</div>
                <div className="unlk-val-bold">{isId ? "Muatan Laut (Ocean FCL)" : "Sea Freight (Ocean FCL)"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Jenis Pengapalan" : "Type of Shipment"}</div>
                <div className="unlk-val-bold">1 x 20&apos; FCL Food-Grade</div>
              </div>
            </div>

            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Estimasi Pengapalan & Pengiriman" : "Estimated Shipment & Delivery"}</div>
              <div className="unlk-val-bold">
                {isId
                  ? "Maksimal 21 hari setelah Pembayaran Uang Muka (DP)"
                  : "Within 21 days after receipt of Advance Payment"}
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: Ports & Incoterm (Left 50%) | Origin, Destination & Payment Terms (Right 50%) */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Pelabuhan Muat (POL)" : "Port of Loading (POL)"}</div>
                <div className="unlk-val-bold">{pol}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Pelabuhan Bongkar (POD)" : "Port of Discharge (POD)"}</div>
                <div className="unlk-val-bold">{pod}</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Asuransi Laut" : "Marine Insurance"}</div>
                <div className="unlk-val-bold">
                  {incoterm === "CIF"
                    ? (isId ? "Ditanggung Penjual (110%)" : "Covered by Seller (110%)")
                    : (isId ? "Ditanggung Pembeli (FOB)" : "Buyer Coverage (FOB)")}
                </div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Incoterm Perdagangan" : "Trade Incoterm"}</div>
                <div className="unlk-val-bold">{incoterm} Makassar (2020)</div>
              </div>
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Negara Asal Barang" : "Country of Origin of Goods"}</div>
                <div className="unlk-val-bold">Indonesia</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Negara Tujuan Akhir" : "Country of Final Destination"}</div>
                <div className="unlk-val-bold">{buyerCountry || "United Arab Emirates"}</div>
              </div>
            </div>

            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Syarat / Metode Pembayaran" : "Terms / Method of Payment"}</div>
              <div className="unlk-val-bold">
                {paymentTerms ||
                  (isId
                    ? "Telegraphic Transfer (T/T) - 50% Uang Muka (DP), 50% terhadap Salinan B/L"
                    : "Telegraphic Transfer (T/T) - 50% Advance Payment, 50% against Copy of B/L")}
              </div>
            </div>
          </div>
        </div>

        {/* ROW 4: LINE ITEMS TABLE */}
        <table className="unlk-items-table">
          <thead>
            <tr>
              <th style={{ width: "5%", border: "1.5px solid #64748b" }} className="text-center unlk-col-no">No</th>
              <th style={{ width: "9.5%", border: "1.5px solid #64748b" }}>{isId ? "Kode HS" : "HS Code"}</th>
              <th style={{ width: "35.5%", border: "1.5px solid #64748b" }}>{isId ? "Deskripsi Barang" : "Description of Goods"}</th>
              <th style={{ width: "11.5%", border: "1.5px solid #64748b" }}>{isId ? "Kuantitas" : "Unit Quantity"}</th>
              <th style={{ width: "9.5%", border: "1.5px solid #64748b" }}>{isId ? "Satuan" : "Unit Type"}</th>
              <th style={{ width: "10.5%", border: "1.5px solid #64748b" }}>{isId ? "Harga Satuan" : "Unit Price"}</th>
              <th style={{ width: "18.5%", border: "1.5px solid #64748b" }}>{isId ? "Total Harga" : "Amount"}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="unlk-item-main-row">
              <td className="text-center font-mono text-xs tabular-nums text-slate-600 unlk-col-no" style={{ border: "1.5px solid #64748b" }}>1</td>
              <td className="text-center font-semibold" style={{ border: "1.5px solid #64748b" }}>{hsCode}</td>
              <td style={{ border: "1.5px solid #64748b" }}>
                <div className="unlk-val-bold">{productName}</div>
                <div className="unlk-item-spec">
                  • {isId
                    ? "Spesifikasi: Mutu Ekspor Grade A, Kadar Air ≤ 2.5%, Mesh 16-18, Kemurnian 99%"
                    : "Specification: Grade A Export Quality, Moisture Max 2.5%, Mesh 16-18, Purity 99%"}
                </div>
                <div className="unlk-item-spec">
                  • {isId
                    ? `Kemasan: Karung Kertas Kraft Multiwall 20 kg neto dengan Lapisan PE Food-Grade (${formatNumber(bagsCount)} Karung)`
                    : `Packing: 20 kg net / Multiwall Kraft Paper Bag with Food-Grade PE Inner Liner (${formatNumber(bagsCount)} Bags)`}
                </div>
                <div className="unlk-item-spec">
                  • {isId
                    ? `Berat Neto: ${formatNumber(netWeightKgs, 2)} Kgs | Berat Bruto: ${formatNumber(grossWeightKgs, 2)} Kgs | Muatan: 1 x 20' FCL`
                    : `Net Weight: ${formatNumber(netWeightKgs, 2)} Kgs | Gross Weight: ${formatNumber(grossWeightKgs, 2)} Kgs | Load: 1 x 20' FCL`}
                </div>
              </td>
              <td className="text-right font-semibold unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>{formatNumber(netWeightMT, 2)}</td>
              <td className="text-center unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>MT</td>
              <td className="text-right unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>{formatMoney(unitPricePerMT, currency)}</td>
              <td className="text-right font-bold unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>{formatMoney(totalAmount, currency)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr className="unlk-subtotal-row">
              <td colSpan={3} className="unlk-subtotal-label" style={{ border: "1.5px solid #64748b" }}>{isId ? "Total Halaman Ini" : "Total This Page"}</td>
              <td className="text-right font-semibold unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>{formatNumber(netWeightMT, 2)}</td>
              <td className="text-center unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>MT</td>
              <td className="text-center font-normal text-slate-400" style={{ border: "1.5px solid #64748b" }}>—</td>
              <td className="text-right font-bold unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>{formatMoney(totalAmount, currency)}</td>
            </tr>
            <tr className="unlk-subtotal-row unlk-consignment-total-row">
              <td colSpan={3} className="unlk-subtotal-label font-bold" style={{ border: "1.5px solid #64748b" }}>{isId ? "Total Konsinyasi" : "Consignment Total"} ({incoterm} Makassar)</td>
              <td className="text-right font-bold unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>{formatNumber(netWeightMT, 2)}</td>
              <td className="text-center font-bold unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>MT</td>
              <td className="text-center font-normal text-slate-400" style={{ border: "1.5px solid #64748b" }}>—</td>
              <td className="text-right font-bold unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>{currency} {formatNumber(totalAmount, 2)}</td>
            </tr>
          </tfoot>
        </table>

        {/* ROW 5: BOTTOM 50/50 SPLIT FOOTER (Additional Info + Bank Details LEFT | Total + Incoterms + Signatory + Signature RIGHT) */}
        <div className="unlk-row-50-50 unlk-border-t">
          {/* Left 50%: Additional Info + Bank Details */}
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-cell unlk-border-b" style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
              <div>
                <div className="unlk-lbl">{isId ? "Terbilang (Amount in Words)" : "Amount in Words"}</div>
                <div className="unlk-val" style={{ lineHeight: 1.42 }}>
                  <b>{isId ? "Terbilang:" : "Say:"}</b> <i>{amountInWords}</i>
                </div>
              </div>
              <div style={{ paddingTop: "6px", borderTop: "1px solid #e2e8f0" }}>
                <div className="unlk-val" style={{ lineHeight: 1.42 }}>
                  <b>{isId ? "Total Muatan:" : "Total Volume:"}</b>{" "}
                  {isId
                    ? `${formatNumber(bagsCount)} Karung Kertas Kraft Multiwall @ 20 kg Neto dimuat dalam Kontainer 1 x 20' FCL Food-Grade.`
                    : `${formatNumber(bagsCount)} Multiwall Kraft Paper Bags @ 20 kg Net loaded in 1 x 20' FCL Food-Grade Container.`}
                </div>
              </div>
            </div>

            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Rincian Bank Penerima (Beneficiary Bank)" : "Beneficiary Bank Details"}</div>
              <div className="unlk-bank-lines">
                <div><b>{isId ? "Nama Bank:" : "Bank Name:"}</b> {bankName || "PT. Bank Mandiri (Persero) Tbk"}</div>
                <div><b>{isId ? "Alamat Bank:" : "Bank Address:"}</b> {shipment.bankAddress || "Jl. Boulevard, Panakkukang, Makassar, South Sulawesi, Indonesia"}</div>
                <div><b>{isId ? "Nama Rekening:" : "Account Name:"}</b> {exporterName}</div>
                <div><b>{isId ? "Nomor Rekening:" : "Account Number:"}</b> {bankAccountNo || "152-00-9876543-2"} ({isId ? "Rekening USD" : "USD Account"})</div>
                <div><b>{isId ? "Kode SWIFT:" : "SWIFT Code:"}</b> {bankSwift || "BMRIIDJA"} | <b>{isId ? "Mata Uang:" : "Currency:"}</b> {currency} ({isId ? "Dolar Amerika Serikat" : "United States Dollar"})</div>
              </div>
            </div>
          </div>

          {/* Right 50%: TOTAL + Incoterms/Currency + Signatory Company + Authorized Signatory + Signature */}
          <div className="unlk-col-stack">
            <div className="unlk-cell unlk-border-b unlk-total-bar">
              <span className="unlk-val-bold">TOTAL ({incoterm} MAKASSAR):</span>
              <span className="unlk-val-bold" style={{ whiteSpace: "nowrap" }}>
                {currency} {formatNumber(totalAmount, 2)}
              </span>
            </div>

            <div className="unlk-subrow-2col unlk-border-b">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Tempat & Tanggal Penerbitan" : "Place and Date of Issue"}</div>
                <div className="unlk-val-bold">MAKASSAR, INDONESIA</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Tanggal Penerbitan" : "Date of Issue"}</div>
                <div className="unlk-val-bold">08 Nov 2026</div>
              </div>
            </div>

            <div className="unlk-cell unlk-border-b">
              <div className="unlk-lbl">{isId ? "Perusahaan Penandatangan" : "Signatory Company"}</div>
              <div className="unlk-val-bold">{exporterName}</div>
            </div>

            <div className="unlk-cell unlk-sig-zone unlk-flex-fill" style={{ minHeight: "105px", padding: "6px 8px" }}>
              <div className="unlk-lbl mb-1">{isId ? "Tanda Tangan & Cap Resmi" : "Authorized Signature & Official Seal"}</div>
              <UnlkSignatureBox
                shipment={shipment}
                exporterName={exporterName}
                signatoryName={sigFull}
                signatoryRole={sigRoleText}
                onOpenSignatureModal={onOpenSignatureModal}
                update={update}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// 2. SALES CONTRACT (SC) COMPONENT
// --------------------------------------------------------------------------
function SalesContractDoc({
  shipment,
  exporterName,
  exporterAddress,
  buyerName,
  buyerAddress,
  buyerCountry,
  buyerPicName,
  buyerPicRole,
  buyerPhone,
  buyerEmail,
  signatoryName,
  signatoryRole,
  poNumber,
  bankName,
  bankAccountNo,
  bankSwift,
  paymentTerms,
  pol,
  pod,
  incoterm,
  currency,
  productName,
  hsCode,
  bagsCount,
  netWeightMT,
  unitPricePerMT,
  totalAmount,
  amountInWords,
  contractSpecialTerms,
  contractLayout = "1-page",
  isId = false,
  onOpenSignatureModal,
  update,
}: {
  shipment?: Shipment;
  exporterName: string;
  exporterAddress: string;
  buyerName: string;
  buyerAddress: string;
  buyerCountry: string;
  buyerPicName?: string;
  buyerPicRole?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  signatoryName?: string;
  signatoryRole?: string;
  poNumber?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankSwift?: string;
  paymentTerms?: string;
  pol: string;
  pod: string;
  incoterm: string;
  currency: string;
  productName: string;
  hsCode: string;
  bagsCount: number;
  netWeightMT: number;
  unitPricePerMT: number;
  totalAmount: number;
  amountInWords: string;
  contractSpecialTerms?: string;
  contractLayout?: "1-page" | "2-page";
  isId?: boolean;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
}) {
  const is2Page = contractLayout === "2-page";

  return (
    <div className={`doc-content-wrapper doc-contract-wrapper ${is2Page ? "mode-2page" : "mode-1page"}`}>
      <DocTitleBanner
        title={isId ? "KONTRAK PENJUALAN EKSPOR (SALES CONTRACT)" : "SALES CONTRACT"}
        themeColor={shipment?.letterheadLayout === "geometric" ? shipment?.letterheadDividerColor : undefined}
      />

      <div className="doc-contract-ref-bar">
        <span>
          {isId ? "No. Kontrak:" : "Contract No:"} <b>SC/IEI-ABF/XI/2026/001</b>
        </span>
        <span>|</span>
        <span>
          {isId ? "Tanggal:" : "Date:"} <span>{isId ? "2 November 2026" : "November 2, 2026"}</span>
        </span>
        {poNumber && (
          <>
            <span>|</span>
            <span>
              {isId ? "Ref. Buyer PO:" : "Buyer PO Ref:"} <span>{poNumber}</span>
            </span>
          </>
        )}
      </div>

      <p className="doc-preamble-text">
        {isId
          ? "Kontrak Penjualan ini dibuat dan disepakati oleh dan antara kedua belah pihak berikut:"
          : "This Sales Contract is made and entered into by and between:"}
      </p>

      <div className="doc-contract-parties-grid">
        <div className="contract-party-card">
          <div className="contract-party-header">
            {isId ? "PIHAK PENJUAL (THE SELLER)" : "THE SELLER"}
          </div>
          <b className="party-name">{exporterName}</b>
          <p className="party-address">{exporterAddress}</p>
          <p className="party-phone">
            Telp: +62 812 3456 7890 | Email: official@indicoexport.com
          </p>
          <p className="party-tax">
            {isId ? "Up:" : "Attn:"} {signatoryName || "Muhajirin Fatona"} (
            {isId ? signatoryRole || "Direktur Ekspor" : signatoryRole || "Export Director"})
          </p>
        </div>

        <div className="contract-party-card">
          <div className="contract-party-header">
            {isId ? "PIHAK PEMBELI (THE BUYER)" : "THE BUYER"}
          </div>
          <b className="party-name">{buyerName}</b>
          <p className="party-address">
            {buyerCountry && !buyerAddress.toLowerCase().includes(buyerCountry.toLowerCase())
              ? `${buyerAddress}, ${buyerCountry}`
              : buyerAddress}
          </p>
          <p className="party-phone">
            Telp: {buyerPhone || "+971 4 223 4567"} | Email: {buyerEmail || "procurement@albarakahfoods.ae"}
          </p>
          <p className="party-tax">
            {isId ? "Up:" : "Attn:"} {buyerPicName || "Mr. Tariq Al-Mansoor"}{" "}
            ({isId ? buyerPicRole || "Direktur Pengadaan" : buyerPicRole || "Procurement Director"})
          </p>
        </div>
      </div>

      {/* JIKA MODE 1-PAGE (STANDAR RESMI): Seluruh 6 Pasal mengalir utuh dalam 1 lembar tanpa pemisah */}
      {!is2Page ? (
        <div className="contract-articles-wrapper">
          <div className="contract-article-block">
            <h4 className="article-title">
              {isId ? "PASAL 1: KOMODITAS & SPESIFIKASI" : "ARTICLE 1: COMMODITY & SPECIFICATION"}
            </h4>
            <p>
              <b>{isId ? "Komoditas:" : "Commodity:"}</b> {productName} |{" "}
              <b>{isId ? "Kode HS:" : "HS Code:"}</b> {hsCode}
            </p>
            <p>
              <b>{isId ? "Kualitas:" : "Quality:"}</b>{" "}
              {isId
                ? "Kualitas Mutu Ekspor Grade A, Kadar Air ≤ 2.5%, Ukuran Butiran Mesh 16-18, Kelarutan 99%, Gula Pereduksi Maks 6%, Sukrosa 80-85%, Timbal (Pb) < 0.2 mg/kg."
                : "Grade A Export Quality, Moisture ≤ 2.5%, Granule Size Mesh 16-18, Solubility 99%, Reducing Sugar Max 6%, Sucrose 80-85%, Lead (Pb) < 0.2 mg/kg."}
            </p>
          </div>

          <div className="contract-article-block">
            <h4 className="article-title">
              {isId ? "PASAL 2: KUANTITAS, KEMASAN & HARGA" : "ARTICLE 2: QUANTITY, PACKING & PRICE"}
            </h4>
            <p>
              <b>{isId ? "Kuantitas:" : "Quantity:"}</b>{" "}
              {isId
                ? `${formatNumber(netWeightMT, 0)} Metrik Ton (${formatNumber(netWeightMT * 1000, 0)} Kg) toleransi +/- 2% atas pilihan Penjual.`
                : `${formatNumber(netWeightMT, 0)} Metric Tons (${formatNumber(netWeightMT * 1000, 0)} Kgs) +/- 2% tolerance at Seller's option.`}
            </p>
            <p>
              <b>{isId ? "Kemasan:" : "Packing:"}</b>{" "}
              {isId
                ? `Dikemas dalam karung kertas Kraft 3 lapis dengan lapisan plastik PE food-grade 20 kg neto. Total ${formatNumber(bagsCount)} karung dimuat dalam 1 x 20ft Kontainer Kering.`
                : `Packed in 20 kg net weight food-grade PE inner liner and 3-ply Kraft Paper outer bag. Total ${formatNumber(bagsCount)} bags loaded in 1 x 20ft Dry Container.`}
            </p>
            <p>
              <b>{isId ? "Harga & Nilai:" : "Price & Value:"}</b> {currency}{" "}
              {formatNumber(unitPricePerMT, 2)} / MT {incoterm} Pelabuhan Makassar, Indonesia (Incoterms 2020) |{" "}
              <b>{isId ? "Total Nilai:" : "Total Value:"}</b> {currency} {formatNumber(totalAmount, 2)}{" "}
              ({isId ? "Terbilang:" : "Say:"} {amountInWords}).
            </p>
          </div>

          <div className="contract-article-block">
            <h4 className="article-title">
              {isId ? "PASAL 3: SYARAT PEMBAYARAN" : "ARTICLE 3: TERMS OF PAYMENT"}
            </h4>
            <p>
              {isId
                ? `Pembayaran melalui Telegraphic Transfer (T/T) ke rekening Penjual (${bankName || "PT. Bank Mandiri (Persero) Tbk"}, No. Rek: ${bankAccountNo || "152-00-9876543-2"}, SWIFT: ${bankSwift || "BMRIIDJA"}):`
                : `Payment by Telegraphic Transfer (T/T) to Seller's designated bank account (${bankName || "PT. Bank Mandiri (Persero) Tbk"}, Acc No: ${bankAccountNo || "152-00-9876543-2"}, SWIFT: ${bankSwift || "BMRIIDJA"}):`}
            </p>
            <ol className="article-ordered-list">
              <li>
                <b>{isId ? "Ketentuan:" : "Terms:"}</b>{" "}
                {paymentTerms ||
                  (isId
                    ? `50% Uang Muka (DP) (${currency} ${formatNumber(totalAmount * 0.5, 2)}) dibayarkan dalam waktu 3 hari kerja.`
                    : `50% Down Payment (${currency} ${formatNumber(totalAmount * 0.5, 2)}) payable within 3 working days.`)}
              </li>
              <li>
                <b>
                  {isId
                    ? `50% Pelunasan Sisa (${currency} ${formatNumber(totalAmount * 0.5, 2)})`
                    : `50% Balance Payment (${currency} ${formatNumber(totalAmount * 0.5, 2)})`}
                </b>{" "}
                {isId
                  ? "dibayarkan dalam 5 hari kerja terhadap salinan pindaian dokumen pengapalan lengkap. Dokumen asli dikirim setelah pelunasan 100% diterima."
                  : "payable within 5 working days against scanned copies of full set shipping documents. Original documents released upon receipt of 100% full payment."}
              </li>
            </ol>
          </div>

          <div className="contract-article-block">
            <h4 className="article-title">
              {isId ? "PASAL 4: KETENTUAN PENGAPALAN" : "ARTICLE 4: SHIPMENT TERMS"}
            </h4>
            <p>
              <b>{isId ? "Pelabuhan Muat:" : "Port of Loading:"}</b> {pol} |{" "}
              <b>{isId ? "Pelabuhan Bongkar:" : "Port of Discharge:"}</b> {pod}
            </p>
            <p>
              <b>{isId ? "Batas Akhir Pengapalan:" : "Latest Shipment:"}</b>{" "}
              {isId ? "25 November 2026" : "November 25, 2026"} |{" "}
              <b>{isId ? "Pengapalan Sebagian:" : "Partial Shipment:"}</b> {isId ? "Tidak Diizinkan" : "Not Allowed"} |{" "}
              <b>{isId ? "Pindah Kapal (Transshipment):" : "Transshipment:"}</b> {isId ? "Diizinkan" : "Allowed"}
            </p>
          </div>

          <div className="contract-article-block">
            <h4 className="article-title">
              {isId ? "PASAL 5: DOKUMEN YANG DIPERLUKAN" : "ARTICLE 5: REQUIRED DOCUMENTS"}
            </h4>
            <p>
              {isId
                ? "Penjual wajib menyediakan: (1) Full Set (3/3) B/L Asli Clean on Board Ocean; (2) Faktur Komersial Asli rangkap 3; (3) Packing List Asli rangkap 3; (4) COO (Surat Keterangan Asal / Form AK / e-COO); (5) Sertifikat Fitosanitari Karantina Pertanian; (6) Sertifikat Analisis (COA) dan Sertifikat Halal."
                : "Seller shall provide: (1) Full Set (3/3) Original Clean on Board Ocean Bill of Lading; (2) Signed Commercial Invoice in 3 originals; (3) Signed Packing List in 3 originals; (4) Certificate of Origin (COO / Form AK / e-COO); (5) Phytosanitary Certificate; (6) Certificate of Analysis (COA) and Halal Certificate."}
            </p>
          </div>

          <div className="contract-article-block">
            <h4 className="article-title">
              {isId ? "PASAL 6: KEADAAN KAHAR & ARBITRASE" : "ARTICLE 6: FORCE MAJEURE & ARBITRATION"}
            </h4>
            <p>
              {isId
                ? "Keadaan Kahar (bencana alam, perang, embargo pemerintah) membebaskan kedua pihak dari tanggung jawab keterlambatan. Setiap perselisihan diselesaikan secara musyawarah mufakat, atau diajukan ke Badan Arbitrase Nasional Indonesia (BANI) sesuai dengan peraturan ICC yang berlaku."
                : "Neither party shall be liable for delay or failure to perform due to Force Majeure (natural disasters, war, government embargo). Any disputes shall be settled amicably, failing which the dispute shall be submitted to the Indonesian National Board of Arbitration (BANI) in accordance with ICC rules."}
            </p>
          </div>

          {contractSpecialTerms && contractSpecialTerms.trim() !== "" && (
            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 7: KETENTUAN KHUSUS / TAMBAHAN" : "ARTICLE 7: SPECIAL CONDITIONS"}
              </h4>
              <p style={{ whiteSpace: "pre-line" }}>{contractSpecialTerms}</p>
            </div>
          )}
        </div>
      ) : (
        /* JIKA MODE 2-PAGE: Pembagian proporsional & padat hukum ICC (Pasal 1-5 di Halaman 1, Pasal 6-10 di Halaman 2) */
        <>
          {/* HALAMAN 1 ARTIKEL: Komersial, Kuantitas, Harga, Pembayaran & Jadwal Pengapalan */}
          <div className="contract-articles-wrapper contract-articles-page-1">
            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 1: KOMODITAS & STANDAR SPESIFIKASI" : "ARTICLE 1: COMMODITY & SPECIFICATION STANDARDS"}
              </h4>
              <p>
                <b>{isId ? "Komoditas:" : "Commodity:"}</b> {productName} |{" "}
                <b>{isId ? "Kode Harmonized System (HS):" : "Harmonized System (HS) Code:"}</b> {hsCode}
              </p>
              <p>
                <b>{isId ? "Spesifikasi Mutu:" : "Quality Specification:"}</b>{" "}
                {isId
                  ? "Kualitas Mutu Ekspor Grade A (Ekspor Premium), Kadar Air ≤ 2.5%, Ukuran Butiran Granul Mesh 16-18, Kelarutan 99%, Gula Pereduksi Maks 6%, Sukrosa 80-85%, Timbal (Pb) < 0.2 mg/kg, Aflatoksin Negatif, Bebas dari hama serangga hidup dan kontaminan asing."
                  : "Grade A Export Quality (Premium Export Grade), Moisture Content ≤ 2.5%, Granule Size Mesh 16-18, Water Solubility 99%, Reducing Sugar Max 6%, Sucrose Content 80-85%, Lead (Pb) < 0.2 mg/kg, Aflatoxin Negative, Free from live insects and foreign contaminants."}
              </p>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 2: KUANTITAS, KEMASAN & TOLERANSI" : "ARTICLE 2: QUANTITY, PACKAGING & TOLERANCE"}
              </h4>
              <p>
                <b>{isId ? "Kuantitas Kontrak:" : "Contract Quantity:"}</b>{" "}
                {isId
                  ? `${formatNumber(netWeightMT, 0)} Metrik Ton (${formatNumber(netWeightMT * 1000, 0)} Kg neto) dengan batas toleransi kuantitas pengapalan +/- 2% atas diskresi Penjual sesuai standar perdagangan komoditas internasional.`
                  : `${formatNumber(netWeightMT, 0)} Metric Tons (${formatNumber(netWeightMT * 1000, 0)} Kgs net weight) with shipment tolerance of +/- 2% at Seller's discretion in line with international commodity trading practice.`}
              </p>
              <p>
                <b>{isId ? "Standar Kemasan:" : "Packaging Standard:"}</b>{" "}
                {isId
                  ? `Dikemas dalam karung kertas Kraft 3 lapis (multi-wall 3-ply Kraft paper) berkekuatan tinggi dengan lapisan kantong dalam plastik PE (Polyethylene) food-grade 20 kg neto per karung. Total muatan ${formatNumber(bagsCount)} karung dimuat rapi dalam 1 x 20ft Full Container Load (FCL Food Grade Dry Container).`
                  : `Packed in 20 kg net weight heavy-duty 3-ply multiwall Kraft paper outer bags with food-grade PE (Polyethylene) inner liner. Total ${formatNumber(bagsCount)} bags stowed in 1 x 20ft Full Container Load (FCL Food Grade Dry Container).`}
              </p>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 3: NILAI KONTRAK & KETENTUAN KOMERSIAL" : "ARTICLE 3: CONTRACT VALUE & COMMERCIAL TERMS"}
              </h4>
              <p>
                <b>{isId ? "Harga Satuan Kontrak:" : "Contract Unit Price:"}</b> {currency}{" "}
                {formatNumber(unitPricePerMT, 2)} / MT {incoterm} Pelabuhan Makassar, Sulawesi Selatan, Indonesia (Incoterms 2020).
              </p>
              <p>
                <b>{isId ? "Total Nilai Kontrak:" : "Total Contract Value:"}</b> {currency}{" "}
                {formatNumber(totalAmount, 2)} ({isId ? "Terbilang:" : "Say:"} {amountInWords}).
              </p>
              <p>
                {isId
                  ? "Harga tersebut sudah mencakup biaya pengadaan, pengemasan ekspor, pengangkutan lokal, fumigasi, penanganan terminal di pelabuhan muat, dan pengurusan kepabeanan ekspor (PEB) Indonesia."
                  : "The unit price includes product cost, export packaging, inland transport, fumigation, terminal handling charges at Port of Loading, and Indonesian export customs clearance."}
              </p>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 4: SYARAT PEMBAYARAN & REKENING BANK" : "ARTICLE 4: TERMS OF PAYMENT & BANKING PROTOCOL"}
              </h4>
              <p>
                {isId
                  ? `Seluruh pembayaran wajib ditransfer melalui Telegraphic Transfer (T/T) dalam mata uang USD ke rekening bank resmi Penjual (${bankName || "PT. Bank Mandiri (Persero) Tbk"}, No. Rekening: ${bankAccountNo || "152-00-9876543-2"}, SWIFT: ${bankSwift || "BMRIIDJA"}, Atas Nama: ${exporterName}) dengan skema bertahap:`
                  : `All payments shall be remitted via Telegraphic Transfer (T/T) in USD currency to Seller's designated bank account (${bankName || "PT. Bank Mandiri (Persero) Tbk"}, Acc No: ${bankAccountNo || "152-00-9876543-2"}, SWIFT: ${bankSwift || "BMRIIDJA"}, Beneficiary: ${exporterName}) according to the following schedule:`}
              </p>
              <ol className="article-ordered-list">
                <li>
                  <b>{isId ? "Uang Muka (Down Payment 50%):" : "Advance Deposit (50% Down Payment):"}</b>{" "}
                  {currency} {formatNumber(totalAmount * 0.5, 2)}{" "}
                  {isId
                    ? "wajib disetorkan oleh Pembeli dalam waktu 3 (tiga) hari kerja perbankan setelah penandatanganan Kontrak Penjualan ini untuk memulai proses produksi, kemasan, dan pemesanan ruang kapal."
                    : "payable within 3 (three) banking days following the execution of this Sales Contract to initiate production, export packing, and vessel booking."}
                </li>
                <li>
                  <b>{isId ? "Pelunasan Sisa (50% Balance Payment):" : "Final Balance (50% Balance Payment):"}</b>{" "}
                  {currency} {formatNumber(totalAmount * 0.5, 2)}{" "}
                  {isId
                    ? "wajib disetorkan dalam waktu 5 (lima) hari kerja setelah diterimanya salinan pindaian (scanned copy) dokumen pengapalan lengkap termasuk Bill of Lading asli. Dokumen fisik asli akan segera dikirimkan melalui kurir ekspres internasional (DHL/FedEx) atau diinstruksikan melalui Telex Release setelah pembayaran 100% lunas tercatat di rekening Penjual."
                    : "payable within 5 (five) working days upon receipt of scanned copies of complete shipping documents including original Bill of Lading. Original documents shall be dispatched via international express courier (DHL/FedEx) or Telex Released upon 100% full fund clearance."}
                </li>
              </ol>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 5: JADWAL PENGAPALAN & LOGISTIK MARITIM" : "ARTICLE 5: SHIPMENT & MARITIME LOGISTICS SCHEDULE"}
              </h4>
              <p>
                <b>{isId ? "Pelabuhan Muat (POL):" : "Port of Loading (POL):"}</b> {pol} |{" "}
                <b>{isId ? "Pelabuhan Bongkar (POD):" : "Port of Discharge (POD):"}</b> {pod}
              </p>
              <p>
                <b>{isId ? "Batas Akhir Pengapalan (Latest Shipment):" : "Latest Shipment Date:"}</b>{" "}
                {isId ? "25 November 2026" : "November 25, 2026"} |{" "}
                <b>{isId ? "Pengapalan Parsial (Partial Shipment):" : "Partial Shipment:"}</b>{" "}
                {isId ? "Tidak Diizinkan" : "Not Allowed"} |{" "}
                <b>{isId ? "Pindah Kapal (Transshipment):" : "Transshipment:"}</b>{" "}
                {isId ? "Diizinkan" : "Allowed"}
              </p>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 6: DOKUMEN PENGAPALAN RESMI (SHIPPING DOCUMENTS)" : "ARTICLE 6: OFFICIAL SHIPPING & EXPORT DOCUMENTS"}
              </h4>
              <p>
                {isId
                  ? "Penjual berkewajiban menyiapkan dan menyerahkan kelengkapan dokumen ekspor standar internasional kepada Pembeli sebagai berikut: (1) 1 Set Lengkap (3/3) Bill of Lading (B/L) Asli Clean on Board Ocean diterbitkan untuk order pembeli; (2) Faktur Komersial (Commercial Invoice) Asli bertandatangan bermeterai/stempel dalam rangkap 3; (3) Daftar Kemasan (Packing List) Asli bertandatangan dalam rangkap 3; (4) Surat Keterangan Asal (Certificate of Origin / COO Form AK / e-COO) resmi dari instansi pemerintah/KADIN; (5) Sertifikat Fitosanitari resmi dari Badan Karantina Pertanian Republik Indonesia; (6) Sertifikat Analisis Mutu Laboratorium (COA) dan Sertifikat Halal resmi."
                  : "Seller shall prepare and deliver the following complete set of international export documents to the Buyer: (1) Full Set (3/3) Original Clean on Board Ocean Bill of Lading; (2) Signed Commercial Invoice in 3 originals; (3) Signed Packing List in 3 originals; (4) Certificate of Origin (COO / Form AK / e-COO) issued by Indonesian Chamber of Commerce / Ministry of Trade; (5) Phytosanitary Certificate issued by Indonesian Agricultural Quarantine Agency; (6) Certificate of Analysis (COA) and official Halal Certificate."}
              </p>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 7: PEMERIKSAAN MUTU, SURVEYOR & VERIFIKASI" : "ARTICLE 7: QUALITY INSPECTION, SURVEYOR & VERIFICATION"}
              </h4>
              <p>
                {isId
                  ? "Pemeriksaan kuantitas, kemasan dan mutu akhir dilakukan di gudang pelabuhan muat sebelum pemuatan ke dalam peti kemas oleh surveyor independen terakreditasi internasional (seperti Sucofindo / PT Surveyor Indonesia / SGS). Sertifikat hasil inspeksi yang diterbitkan surveyor menjadi bukti pemenuhan spesifikasi sebelum keberangkatan kapal. Pembeli berhak melakukan verifikasi inspeksi mandiri atau menunjuk perwakilan pada saat pemuatan dengan seluruh biaya koordinasi ditanggung pihak masing-masing."
                  : "Final quantity, packaging, and quality inspection shall be conducted at Port of Loading warehouse prior to container stuffing by an accredited independent surveyor (such as Sucofindo / Surveyor Indonesia / SGS). The inspection certificate issued serves as prima facie evidence of conformity prior to vessel departure. Buyer is entitled to perform inspection verification at their discretion at Port of Loading."}
              </p>
            </div>
          </div>

          {/* PEMISAH HALAMAN: Page Break Print & Divider Visual Layar */}
          <div className="doc-contract-page-break" />
          <div className="doc-contract-screen-divider">
            <span>{isId ? "— HALAMAN 2: PROSEDUR KLAIM, KAHAR & PENGESAHAN KONTRAK —" : "— PAGE 2: CLAIMS, FORCE MAJEURE & CONTRACT EXECUTION —"}</span>
          </div>

          {/* HEADER RESMI AWAL HALAMAN 2 */}
          <div className="doc-contract-page-2-header">
            <span>{isId ? "KONTRAK PENJUALAN EKSPOR (SALES CONTRACT)" : "SALES CONTRACT"} · REF: SC/IEI-ABF/XI/2026/001</span>
            <span>{isId ? "HALAMAN 2 DARI 2" : "PAGE 2 OF 2"}</span>
          </div>

          {/* HALAMAN 2 ARTIKEL: Dokumen, Inspeksi, Klaim, Kahar & Arbitrase */}
          <div className="contract-articles-wrapper contract-articles-page-2">
            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 8: PROSEDUR KLAIM & GANTI RUGI" : "ARTICLE 8: CLAIMS PROCEDURE, DISCREPANCIES & REMEDIES"}
              </h4>
              <p>
                {isId
                  ? "Pembeli berhak memeriksa kondisi fisik kargo setibanya di Pelabuhan Bongkar (Jebel Ali Port). Setiap klaim atas perbedaan mutu spesifikasi atau susut kuantitas wajib diajukan secara tertulis dalam jangka waktu paling lambat 14 (empat belas) hari kalender terhitung sejak tanggal pembongkaran kontainer di pelabuhan tujuan, dengan menyertakan bukti tertulis berupa Laporan Survei Bersama (Joint Survey Report) dari surveyor internasional terakreditasi. Klaim yang diajukan melampaui tenggat waktu tersebut dinyatakan gugur demi hukum."
                  : "The Buyer is entitled to inspect cargo upon discharge at Port of Discharge (Jebel Ali Port). Any claims regarding quality discrepancy or weight shortage must be lodged in writing within 14 (fourteen) calendar days from the container discharge date, supported by a formal Joint Survey Report from an accredited international surveyor. Any claims submitted beyond this period shall be deemed null and void."}
              </p>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 9: KEADAAN KAHAR (FORCE MAJEURE) & KESULITAN BESAR" : "ARTICLE 9: FORCE MAJEURE & HARDSHIP CLAUSE"}
              </h4>
              <p>
                {isId
                  ? "Tidak ada pihak yang dianggap melanggar kontrak atau bertanggung jawab atas keterlambatan kinerja akibat Keadaan Kahar sebagaimana didefinisikan dalam ICC Force Majeure Clause 2020 (termasuk namun tidak terbatas pada bencana alam dahsyat, perang, blokade maritim militer, kerusuhan, pandemi global, dan kebijakan embargo atau larangan ekspor/impor darurat pemerintah). Pihak yang terdampak wajib memberitahukan pihak lainnya secara tertulis disertai bukti resmi dalam waktu 7 (tujuh) hari kalender sejak peristiwa terjadi."
                  : "Neither party shall be held liable for delay or failure in performing contract obligations resulting from Force Majeure as defined under the ICC Force Majeure Clause 2020 (including natural disasters, armed conflicts, maritime blockades, pandemics, and emergency statutory export/import bans). The affected party shall notify the other party in writing with official verification within 7 (seven) calendar days of occurrence."}
              </p>
            </div>

            <div className="contract-article-block">
              <h4 className="article-title">
                {isId ? "PASAL 10: HUKUM YANG BERLAKU & PENYELESAIAN SENGKETA" : "ARTICLE 10: GOVERNING LAW & DISPUTE RESOLUTION"}
              </h4>
              <p>
                {isId
                  ? "Kontrak ini diatur dan ditafsirkan sesuai dengan ketentuan Incoterms 2020 dan prinsip hukum perdagangan internasional ICC. Setiap perselisihan atau sengketa yang timbul wajib diselesaikan terlebih dahulu melalui musyawarah mufakat secara itikad baik dalam waktu 30 (tiga puluh) hari kalender. Apabila mufakat tidak tercapai, perselisihan akan diputus melalui arbitrase mengikat pada Badan Arbitrase Nasional Indonesia (BANI) di Jakarta atau ICC International Court of Arbitration, dengan putusan yang bersifat final dan mengikat kedua belah pihak."
                  : "This contract shall be construed in accordance with Incoterms 2020 and recognized international commercial practices. Any disputes arising out of this contract shall first be settled through amicable good-faith negotiations within 30 (thirty) days. Failing amicable resolution, the dispute shall be finally resolved by binding arbitration under the rules of the Indonesian National Board of Arbitration (BANI) or ICC International Court of Arbitration, whose award shall be final and binding."}
              </p>
            </div>

            {contractSpecialTerms && contractSpecialTerms.trim() !== "" && (
              <div className="contract-article-block">
                <h4 className="article-title">
                  {isId ? "PASAL 11: KETENTUAN KHUSUS / KESEPAKATAN TAMBAHAN" : "ARTICLE 11: SPECIAL CONDITIONS & CUSTOM ADDENDA"}
                </h4>
                <p style={{ whiteSpace: "pre-line" }}>{contractSpecialTerms}</p>
              </div>
            )}
          </div>
        </>
      )}

      <p className="doc-witness-clause">
        {isId
          ? "DEMIKIANLAH, kedua belah pihak telah menyepakati dan menandatangani Kontrak ini dalam rangkap dua dengan kekuatan hukum yang sama."
          : "IN WITNESS WHEREOF, both parties have executed this Contract in duplicate with equal legal force."}
      </p>

      <div className="doc-dual-signatures">
        <div className="sig-side">
          <span className="sig-header-txt">
            {isId ? "PIHAK PEMBELI (THE BUYER)" : "THE BUYER"}
          </span>
          <b className="sig-company-name">{isId ? `Untuk ${buyerName}` : `For ${buyerName}`}</b>
          <div className="sig-box-space" />
          <b className="sig-name" style={{ fontSize: "10.5pt", lineHeight: 1.25 }}>{buyerPicName || "Mr. Tariq Al-Mansoor"}</b>
          <span className="sig-sub" style={{ fontSize: "9.5pt", lineHeight: 1.25 }}>{buyerPicRole || (isId ? "Direktur Pengadaan" : "Procurement Director")}</span>
        </div>

        <div className="sig-side sig-side-right">
          <span className="sig-header-txt">
            {isId ? "PIHAK PENJUAL (THE SELLER)" : "THE SELLER"}
          </span>
          <b className="sig-company-name">{isId ? `Untuk ${exporterName}` : `For ${exporterName}`}</b>
          <div className="sig-box-space">
            {shipment?.sellerSignatureImage ? (
              <div className="sig-rendered-wrap">
                <img
                  src={shipment.sellerSignatureImage}
                  alt="Seller Signature"
                  className="doc-rendered-signature"
                  style={{
                    maxHeight: "56px",
                    width: "auto",
                    objectFit: "contain",
                    cursor: onOpenSignatureModal ? "pointer" : "default",
                  }}
                  onClick={() => onOpenSignatureModal?.("seller")}
                  title="Klik untuk mengubah tanda tangan"
                />
                <div className="sig-verify-badge no-print">
                  <span className="sig-verify-check">✓</span>
                  <span>Signed & Verified ({shipment.sellerSignatureDate || "2026"})</span>
                </div>
                <div className="no-print" style={{ display: "flex", gap: "4px" }}>
                  {onOpenSignatureModal && (
                    <button
                      type="button"
                      className="sig-edit-hover-btn"
                      onClick={() => onOpenSignatureModal("seller")}
                      title="Ganti tanda tangan"
                    >
                      Ubah
                    </button>
                  )}
                  {update && (
                    <button
                      type="button"
                      className="sig-edit-hover-btn"
                      onClick={() => {
                        update("sellerSignatureImage", "" as any);
                        update("sellerSignatureDate", "" as any);
                      }}
                      title="Hapus tanda tangan"
                      style={{ color: "#dc2626" }}
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            ) : onOpenSignatureModal ? (
              <button
                type="button"
                className="doc-btn-click-sign"
                onClick={() => onOpenSignatureModal("seller")}
                title="Pasang tanda tangan digital & stempel resmi eksportir"
              >
                <PenTool size={12} />
                <span>+ Tanda Tangan Eksportir</span>
              </button>
            ) : null}
          </div>
          <b className="sig-name" style={{ fontSize: "10.5pt", lineHeight: 1.25 }}>{signatoryName || "Muhajirin Fatona"}</b>
          <span className="sig-sub" style={{ fontSize: "9.5pt", lineHeight: 1.25 }}>
            {signatoryRole || (isId ? "Direktur Ekspor" : "Export Director")}
          </span>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// --------------------------------------------------------------------------
// 3. COMMERCIAL INVOICE (CI) COMPONENT — INCODOCS / UNLK SINGLE-PAGE FORMAT
// --------------------------------------------------------------------------
function CommercialInvoiceDoc({
  shipment,
  exporterName,
  buyerName,
  buyerAddress,
  buyerCountry,
  buyerPicName,
  buyerPhone,
  buyerEmail,
  signatoryName,
  signatoryRole,
  vesselName,
  containerNumber,
  sealNumber,
  poNumber,
  bankName,
  bankAccountNo,
  bankSwift,
  paymentTerms,
  pol,
  pod,
  incoterm,
  currency,
  productName,
  hsCode,
  bagsCount,
  netWeightKgs,
  grossWeightKgs,
  netWeightMT,
  unitPricePerMT,
  totalAmount,
  amountInWords,
  isId = false,
  onOpenSignatureModal,
  update,
}: {
  shipment?: Shipment;
  exporterName: string;
  buyerName: string;
  buyerAddress: string;
  buyerCountry: string;
  buyerPicName?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  signatoryName?: string;
  signatoryRole?: string;
  vesselName?: string;
  containerNumber?: string;
  sealNumber?: string;
  poNumber?: string;
  bankName?: string;
  bankAccountNo?: string;
  bankSwift?: string;
  paymentTerms?: string;
  pol: string;
  pod: string;
  incoterm: string;
  currency: string;
  productName: string;
  hsCode: string;
  bagsCount: number;
  netWeightKgs: number;
  grossWeightKgs: number;
  netWeightMT: number;
  unitPricePerMT: number;
  totalAmount: number;
  amountInWords: string;
  isId?: boolean;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
}) {
  const fullBuyerAddress =
    buyerCountry && !buyerAddress.toLowerCase().includes(buyerCountry.toLowerCase())
      ? `${buyerAddress}, ${buyerCountry}`
      : buyerAddress;

  const sigFull = signatoryName || "Muhajirin Fatona";
  const sigRoleText = signatoryRole || (isId ? "Direktur Ekspor" : "Export Director");

  const rawVessel = vesselName || "KMTC SHIMIZU V.2611N";
  const vParts = rawVessel.split(/\s+V\./i);
  const vesselOnly = vParts[0] || rawVessel;
  const voyageOnly = vParts[1] ? `V.${vParts[1]}` : "V.2611N";

  const docLineItems = calculateDocumentItems(shipment || {});
  const docTotals = calculateDocumentTotals(docLineItems, currency || "USD");

  return (
    <div className="doc-content-wrapper unlk-doc-wrapper">
      <DocTitleBanner
        title={isId ? "FAKTUR KOMERSIAL (COMMERCIAL INVOICE)" : "COMMERCIAL INVOICE"}
        themeColor={shipment?.letterheadLayout === "geometric" ? shipment?.letterheadDividerColor : undefined}
      />

      <div className="unlk-trade-form">
        {/* ROW 1: Exporter (Left 50%) | Invoice No & Date / B/L No + Reference / Buyer Ref (Right 50%) */}
        <div className="unlk-row-50-50">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Penjual / Eksportir (Seller / Exporter)" : "Exporter"}</div>
            <div className="unlk-val-bold">{exporterName}</div>
            <div className="unlk-val">
              Jl. Adiyaksa Baru No. 1B, Kec. Panakkukang, Kota Makassar, Sulawesi Selatan 90231 – Indonesia
            </div>
            <div className="unlk-val">
              Tel: +62 812-3456-7890 | Email: official@indicoexport.com
            </div>
            <div className="unlk-val" style={{ color: "#334155", fontWeight: 600, marginTop: "2px" }}>
              {isId ? "Narahubung:" : "Contact Person:"} {sigFull} ({sigRoleText})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Nomor & Tanggal Faktur" : "Invoice Number & Date"}</div>
                <div className="unlk-val-bold" style={{ whiteSpace: "nowrap" }}>INV/IEI-DXB/XI/2026/001</div>
                <div className="unlk-val" style={{ color: "#475569", fontWeight: 600, marginTop: "2px", whiteSpace: "nowrap" }}>
                  {isId ? "Tanggal: 08 Nov 2026" : "Date: 08 Nov 2026"}
                </div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Nomor Bill of Lading (B/L)" : "Bill of Lading Number"}</div>
                <div className="unlk-val-bold">{shipment?.blNumber || "KMTC-MKS0091827"}</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Referensi Kontrak" : "Reference"}</div>
                <div className="unlk-val-bold">SC/IEI-ABF/XI/2026/001</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Referensi Pembeli" : "Buyer Reference"}</div>
                <div className="unlk-val-bold">{poNumber || shipment?.poNumber || "ABF/LOI/2026/108"}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 2: Consignee (Left 50%) | Method of Dispatch & Vessel (Right 50% - replaces duplicate Buyer) */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Penerima Barang (Consignee)" : "Consignee"}</div>
            <div className="unlk-val-bold">{buyerName}</div>
            <div className="unlk-val">{fullBuyerAddress}</div>
            <div className="unlk-val">
              Tel: {buyerPhone || "+971 4 223 4567"} | Email: {buyerEmail || "procurement@albarakahfoods.ae"}
            </div>
            <div className="unlk-val" style={{ color: "#334155", fontWeight: 600, marginTop: "2px" }}>
              {isId ? "Kontak:" : "Contact:"} {buyerPicName || "Mr. Tariq Al-Mansoor"} ({buyerPhone || "+971 4 223 4567"})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Metode Pengiriman" : "Method of Dispatch"}</div>
                <div className="unlk-val-bold">{isId ? "Muatan Laut (Ocean FCL)" : "Sea Freight (FCL)"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Jenis Pengapalan" : "Type of Shipment"}</div>
                <div className="unlk-val-bold">1 x 20&apos; FCL Dry Container</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Kapal / Pesawat" : "Vessel / Aircraft"}</div>
                <div className="unlk-val-bold">{vesselOnly}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Nomor Pelayaran" : "Voyage No"}</div>
                <div className="unlk-val-bold">{voyageOnly}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: Ports & Destination (Left 50%) | Origin, Destination & Terms of Payment (Right 50%) */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Pelabuhan Muat" : "Port of Loading"}</div>
                <div className="unlk-val-bold">{pol}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Tanggal Keberangkatan" : "Date of Departure"}</div>
                <div className="unlk-val-bold">21 Nov 2026</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Pelabuhan Bongkar" : "Port of Discharge"}</div>
                <div className="unlk-val-bold">{pod}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Tujuan Akhir" : "Final Destination"}</div>
                <div className="unlk-val-bold">{buyerCountry}</div>
              </div>
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Negara Asal Barang" : "Country Of Origin of Goods"}</div>
                <div className="unlk-val-bold">Indonesia</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Negara Tujuan Akhir" : "Country of Final Destination"}</div>
                <div className="unlk-val-bold">{buyerCountry}</div>
              </div>
            </div>

            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Syarat / Metode Pembayaran" : "Terms / Method of Payment"}</div>
              <div className="unlk-val-bold">
                {paymentTerms ||
                  (isId
                    ? "Telegraphic Transfer (T/T) - 50% Uang Muka (DP), 50% saat Salinan B/L Diterima"
                    : "Telegraphic Transfer (T/T) - 50% Advance Payment, 50% against Copy of B/L")}
              </div>
            </div>
          </div>
        </div>

        {/* ROW 4: LINE ITEMS TABLE (INSTITUTIONAL MULTI-ITEM ENGINE) */}
        <table className="unlk-items-table font-sans">
          <thead>
            <tr className="bg-slate-50 text-[11px]">
              <th style={{ width: "5%", border: "1.5px solid #64748b" }} className="text-center unlk-col-no">No</th>
              <th style={{ width: "9%", border: "1.5px solid #64748b" }} className="text-center">{isId ? "Kode HS" : "HS Code"}</th>
              <th style={{ width: "25%", border: "1.5px solid #64748b" }}>{isId ? "Uraian / Deskripsi Barang" : "Description of Goods"}</th>
              <th style={{ width: "11%", border: "1.5px solid #64748b" }} className="text-center">{isId ? "Kemasan / Satuan" : "Packaging / Unit"}</th>
              <th style={{ width: "10.5%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Kuantitas" : "Quantity"}</th>
              <th style={{ width: "14%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Harga Satuan" : "Unit Price"}</th>
              <th style={{ width: "13.5%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Jumlah Total" : "Amount"}</th>
              <th style={{ width: "12%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Berat Neto / Bruto" : "Net / Gross Wt"}</th>
            </tr>
          </thead>
          <tbody>
            {docLineItems.map((item, idx) => (
              <tr key={idx} className="unlk-item-main-row text-xs">
                <td className="text-center font-mono text-xs tabular-nums text-slate-600 unlk-col-no" style={{ border: "1.5px solid #64748b" }}>
                  {idx + 1}
                </td>
                <td className="text-center font-mono font-bold text-xs tabular-nums text-slate-800" style={{ border: "1.5px solid #64748b" }}>
                  {item.hsCode}
                </td>
                <td style={{ border: "1.5px solid #64748b" }}>
                  <div className="unlk-val-bold">{item.description.toUpperCase()}</div>
                  <div className="unlk-item-spec">
                    Marks: {item.marksAndNumbers} · Vol: {formatNumber(item.volumeCbm, 3)} CBM
                  </div>
                </td>
                <td className="text-center text-xs" style={{ border: "1.5px solid #64748b" }}>
                  {item.packagingType} ({item.unit})
                </td>
                <td className="text-right font-mono font-semibold tabular-nums text-xs unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>
                  {formatNumber(item.quantity)}
                </td>
                <td className="text-right font-mono tabular-nums text-xs unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>
                  {formatMoney(item.unitPrice, currency)}
                </td>
                <td className="text-right font-mono font-bold tabular-nums text-xs unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>
                  {formatMoney(item.totalAmount, currency)}
                </td>
                <td className="text-right font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  <div className="font-semibold text-slate-800">{formatNumber(item.netWeightKg)} Kg N.W.</div>
                  <div className="text-[10px] text-slate-500">{formatNumber(item.grossWeightKg)} Kg G.W.</div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="unlk-subtotal-row">
              <td colSpan={4} className="unlk-subtotal-label font-bold" style={{ border: "1.5px solid #64748b" }}>
                {isId ? `Total Konsinyasi (${incoterm} ${pol.split(",")[0] || "Makassar"})` : `Consignment Total (${incoterm} ${pol.split(",")[0] || "Makassar"})`}
              </td>
              <td className="text-right font-bold font-mono tabular-nums text-xs unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>
                {formatNumber(docTotals.totalQuantity)}
              </td>
              <td className="text-center font-normal text-slate-400" style={{ border: "1.5px solid #64748b" }}>—</td>
              <td className="text-right font-bold font-mono tabular-nums text-xs text-slate-900 unlk-nowrap" style={{ border: "1.5px solid #64748b" }}>
                {currency} {formatNumber(docTotals.totalAmount, 2)}
              </td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                <div>{formatNumber(docTotals.totalNetWeightMT, 3)} MT N.W.</div>
                <div className="text-[10px] text-slate-500">{formatNumber(docTotals.totalGrossWeightMT, 3)} MT G.W.</div>
              </td>
            </tr>
          </tfoot>
        </table>

        {/* ROW 5: BOTTOM 50/50 SPLIT FOOTER */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-cell unlk-border-b" style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
              <div>
                <div className="unlk-lbl">{isId ? "Terbilang (Amount in Words)" : "Amount in Words"}</div>
                <div className="unlk-val" style={{ lineHeight: 1.38 }}>
                  <b>{isId ? "Terbilang:" : "Say:"}</b> <i>{amountInWords}</i>
                </div>
              </div>
              <div style={{ paddingTop: "4px", borderTop: "1px solid #e2e8f0" }}>
                <div className="unlk-val" style={{ lineHeight: 1.38 }}>
                  <b>{isId ? "Total Muatan:" : "Total Volume:"}</b>{" "}
                  {isId
                    ? `${formatNumber(bagsCount)} Karung Multiwall Kraft Paper Bag @ 20 Kg neto dimuat dalam Kontainer 1 x 20' FCL Food-Grade.`
                    : `${formatNumber(bagsCount)} Multiwall Kraft Paper Bags @ 20 Kg net loaded in 1 x 20' FCL Food-Grade Container.`}
                </div>
              </div>
              <div style={{ paddingTop: "4px", borderTop: "1px solid #e2e8f0" }}>
                <div className="unlk-val" style={{ lineHeight: 1.38, color: "#334155" }}>
                  <b>{isId ? "Pernyataan:" : "Declaration:"}</b>{" "}
                  {isId
                    ? "Dengan ini kami menyatakan bahwa faktur ini menunjukkan harga sebenarnya dari barang yang diuraikan dan seluruh keterangan adalah benar serta tepat."
                    : "We hereby certify that this invoice shows the actual price of the goods described and that all particulars are true and correct."}
                </div>
              </div>
            </div>

            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Rincian Bank Penerima (Beneficiary)" : "Beneficiary Bank Details"}</div>
              <div className="unlk-bank-lines">
                <div><b>{isId ? "Nama Bank:" : "Bank Name:"}</b> {bankName || "PT. Bank Mandiri (Persero) Tbk"}</div>
                <div><b>{isId ? "Alamat Bank:" : "Bank Address:"}</b> {shipment?.bankAddress || "Jl. Boulevard, Panakkukang, Makassar, South Sulawesi, Indonesia"}</div>
                <div><b>{isId ? "Nama Pemilik Rekening:" : "Account Name:"}</b> {exporterName}</div>
                <div><b>{isId ? "Nomor Rekening:" : "Account Number:"}</b> {bankAccountNo || "152-00-9876543-2"} ({isId ? "Rekening USD" : "USD Account"})</div>
                <div><b>SWIFT Code:</b> {bankSwift || "BMRIIDJA"} | <b>{isId ? "Mata Uang:" : "Currency:"}</b> {currency}</div>
              </div>
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-cell unlk-border-b unlk-total-bar">
              <span className="unlk-val-bold">{isId ? `TOTAL FAKTUR (${incoterm} MAKASSAR):` : `INVOICE TOTAL (${incoterm} MAKASSAR):`}</span>
              <span className="unlk-val-bold" style={{ whiteSpace: "nowrap" }}>
                {currency} {formatNumber(totalAmount, 2)}
              </span>
            </div>

            <div className="unlk-subrow-2col unlk-border-b">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Tempat & Tanggal Penerbitan" : "Place and Date of Issue"}</div>
                <div className="unlk-val-bold">MAKASSAR, INDONESIA</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Tanggal Penerbitan" : "Date of Issue"}</div>
                <div className="unlk-val-bold">08 Nov 2026</div>
              </div>
            </div>

            <div className="unlk-cell unlk-border-b">
              <div className="unlk-lbl">{isId ? "Perusahaan Penandatangan" : "Signatory Company"}</div>
              <div className="unlk-val-bold">{exporterName}</div>
            </div>

            <div className="unlk-cell unlk-sig-zone unlk-flex-fill" style={{ minHeight: "105px", padding: "6px 8px" }}>
              <div className="unlk-lbl mb-1">{isId ? "Tanda Tangan & Cap Resmi" : "Authorized Signature & Official Seal"}</div>
              <UnlkSignatureBox
                shipment={shipment}
                exporterName={exporterName}
                signatoryName={sigFull}
                signatoryRole={sigRoleText}
                onOpenSignatureModal={onOpenSignatureModal}
                update={update}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// 4. PACKING LIST (PL) COMPONENT — INCODOCS / UNLK SINGLE-PAGE FORMAT
// --------------------------------------------------------------------------
function PackingListDoc({
  shipment,
  exporterName,
  buyerName,
  buyerAddress,
  buyerCountry,
  buyerPicName,
  buyerPhone,
  buyerEmail,
  signatoryName,
  signatoryRole,
  vesselName,
  containerNumber,
  sealNumber,
  poNumber,
  pol,
  pod,
  productName,
  hsCode,
  bagsCount,
  netWeightKgs,
  grossWeightKgs,
  netWeightMT,
  grossWeightMT,
  totalCBM,
  isId = false,
  onOpenSignatureModal,
  update,
}: {
  shipment?: Shipment;
  exporterName: string;
  buyerName: string;
  buyerAddress: string;
  buyerCountry: string;
  buyerPicName?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  signatoryName?: string;
  signatoryRole?: string;
  vesselName?: string;
  containerNumber?: string;
  sealNumber?: string;
  poNumber?: string;
  pol: string;
  pod: string;
  productName: string;
  hsCode: string;
  bagsCount: number;
  netWeightKgs: number;
  grossWeightKgs: number;
  netWeightMT: number;
  grossWeightMT: number;
  totalCBM: number;
  isId?: boolean;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
}) {
  const fullBuyerAddress =
    buyerCountry && !buyerAddress.toLowerCase().includes(buyerCountry.toLowerCase())
      ? `${buyerAddress}, ${buyerCountry}`
      : buyerAddress;

  const sigFull = signatoryName || "Muhajirin Fatona";
  const sigRoleText = signatoryRole || (isId ? "Direktur Ekspor" : "Export Director");

  const rawVessel = vesselName || "KMTC SHIMIZU V.2611N";
  const vParts = rawVessel.split(/\s+V\./i);
  const vesselOnly = vParts[0] || rawVessel;
  const voyageOnly = vParts[1] ? `V.${vParts[1]}` : "V.2611N";

  const docLineItems = calculateDocumentItems(shipment || {});
  const docTotals = calculateDocumentTotals(docLineItems, "USD");

  return (
    <div className="doc-content-wrapper unlk-doc-wrapper">
      <DocTitleBanner
        title={isId ? "DAFTAR KEMASAN (PACKING LIST)" : "PACKING LIST"}
        themeColor={shipment?.letterheadLayout === "geometric" ? shipment?.letterheadDividerColor : undefined}
      />

      <div className="unlk-trade-form">
        {/* ROW 1: Exporter (Left 50%) | Pages + PL No/Date + Invoice Ref/Buyer Ref (Right 50%) */}
        <div className="unlk-row-50-50">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Penjual / Eksportir (Seller / Exporter)" : "Exporter"}</div>
            <div className="unlk-val-bold">{exporterName}</div>
            <div className="unlk-val">
              Jl. Adiyaksa Baru No. 1B, Kec. Panakkukang, Kota Makassar, Sulawesi Selatan 90231 – Indonesia
            </div>
            <div className="unlk-val">
              Tel: +62 812-3456-7890 | Email: official@indicoexport.com
            </div>
            <div className="unlk-val" style={{ color: "#334155", fontWeight: 600, marginTop: "2px" }}>
              {isId ? "Narahubung:" : "Contact Person:"} {sigFull} ({sigRoleText})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Nomor & Tanggal Packing List" : "Packing List Number & Date"}</div>
                <div className="unlk-val-bold" style={{ whiteSpace: "nowrap" }}>PL/IEI-DXB/XI/2026/001</div>
                <div className="unlk-val" style={{ color: "#475569", fontWeight: 600, marginTop: "2px", whiteSpace: "nowrap" }}>
                  {isId ? "Tanggal: 08 Nov 2026" : "Date: 08 Nov 2026"}
                </div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Nomor Bill of Lading (B/L)" : "Bill of Lading Number"}</div>
                <div className="unlk-val-bold">{shipment?.blNumber || "KMTC-MKS0091827"}</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Referensi Faktur (Invoice Ref)" : "Invoice Reference"}</div>
                <div className="unlk-val-bold">INV/IEI-DXB/XI/2026/001</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Referensi Pembeli" : "Buyer Reference"}</div>
                <div className="unlk-val-bold">{poNumber || shipment?.poNumber || "ABF/LOI/2026/108"}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 2: Consignee (Left 50%) | Method of Dispatch & Vessel (Right 50% - replaces duplicate Buyer) */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Penerima Barang (Consignee)" : "Consignee"}</div>
            <div className="unlk-val-bold">{buyerName}</div>
            <div className="unlk-val">{fullBuyerAddress}</div>
            <div className="unlk-val">
              Tel: {buyerPhone || "+971 4 223 4567"} | Email: {buyerEmail || "procurement@albarakahfoods.ae"}
            </div>
            <div className="unlk-val" style={{ color: "#334155", fontWeight: 600, marginTop: "2px" }}>
              {isId ? "Kontak:" : "Contact:"} {buyerPicName || "Mr. Tariq Al-Mansoor"} ({buyerPhone || "+971 4 223 4567"})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Metode Pengiriman" : "Method of Dispatch"}</div>
                <div className="unlk-val-bold">{isId ? "Muatan Laut (Ocean FCL)" : "Sea Freight (FCL)"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Jenis Pengapalan" : "Type of Shipment"}</div>
                <div className="unlk-val-bold">1 x 20&apos; FCL Dry Container</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Kapal / Pesawat" : "Vessel / Aircraft"}</div>
                <div className="unlk-val-bold">{vesselOnly}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Nomor Pelayaran" : "Voyage No"}</div>
                <div className="unlk-val-bold">{voyageOnly}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: Transport & Container Grid */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Pelabuhan Muat" : "Port of Loading"}</div>
                <div className="unlk-val-bold">{pol}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Pelabuhan Bongkar" : "Port of Discharge"}</div>
                <div className="unlk-val-bold">{pod}</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Nomor Kontainer" : "Container Number"}</div>
                <div className="unlk-val-bold">{containerNumber || "TGHU 2468135"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Nomor Segel" : "Seal Number"}</div>
                <div className="unlk-val-bold">{sealNumber || "IDMKS998877"}</div>
              </div>
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Negara Asal Barang" : "Country Of Origin of Goods"}</div>
                <div className="unlk-val-bold">Indonesia</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Negara Tujuan Akhir" : "Country of Final Destination"}</div>
                <div className="unlk-val-bold">{buyerCountry}</div>
              </div>
            </div>

            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Dimensi & Kemasan Karung" : "Packing & Bag Dimension"}</div>
              <div className="unlk-val-bold">
                {isId
                  ? "Karung Kertas Kraft Multiwall 3 Lapis dengan Lapisan PE Food-Grade (60 x 40 x 12 cm)"
                  : "3-Ply Multiwall Kraft Paper Bag with Food-Grade PE Liner (60 x 40 x 12 cm)"}
              </div>
            </div>
          </div>
        </div>

        {/* ROW 4: PACKING ITEMS TABLE (INSTITUTIONAL MULTI-ITEM ENGINE) */}
        <table className="unlk-items-table font-sans">
          <thead>
            <tr className="bg-slate-50 text-[11px]">
              <th style={{ width: "5%", border: "1.5px solid #64748b" }} className="text-center unlk-col-no">No</th>
              <th style={{ width: "9%", border: "1.5px solid #64748b" }} className="text-center">{isId ? "Kode HS" : "HS Code"}</th>
              <th style={{ width: "25%", border: "1.5px solid #64748b" }}>{isId ? "Uraian / Deskripsi Barang" : "Description of Goods"}</th>
              <th style={{ width: "11%", border: "1.5px solid #64748b" }} className="text-center">{isId ? "Kemasan" : "Packaging"}</th>
              <th style={{ width: "11%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Kuantitas" : "Quantity"}</th>
              <th style={{ width: "13%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Berat Bersih" : "Net Weight"}</th>
              <th style={{ width: "13%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Berat Kotor" : "Gross Weight"}</th>
              <th style={{ width: "13%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Ukuran (CBM)" : "Meas. (CBM)"}</th>
            </tr>
          </thead>
          <tbody>
            {docLineItems.map((item, idx) => (
              <tr key={idx} className="unlk-item-main-row text-xs">
                <td className="text-center font-mono text-xs tabular-nums text-slate-600 unlk-col-no" style={{ border: "1.5px solid #64748b" }}>
                  {idx + 1}
                </td>
                <td className="text-center font-mono font-bold text-xs tabular-nums text-slate-800" style={{ border: "1.5px solid #64748b" }}>
                  {item.hsCode}
                </td>
                <td style={{ border: "1.5px solid #64748b" }}>
                  <div className="unlk-val-bold">{item.description.toUpperCase()}</div>
                  <div className="unlk-item-spec">
                    • Marks: {item.marksAndNumbers}
                  </div>
                  <div className="unlk-item-spec">
                    • {pod.split(",")[0] || "DUBAI"} - {buyerCountry || "UAE"} / MADE IN INDONESIA
                  </div>
                </td>
                <td className="text-center text-xs" style={{ border: "1.5px solid #64748b" }}>
                  {item.packagingType}
                </td>
                <td className="text-right font-mono font-semibold tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  {formatNumber(item.quantity)} {item.unit}
                </td>
                <td className="text-right font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  <div className="font-semibold text-slate-800">{formatNumber(item.netWeightKg, 2)} Kg</div>
                </td>
                <td className="text-right font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  <div className="font-semibold text-slate-800">{formatNumber(item.grossWeightKg, 2)} Kg</div>
                </td>
                <td className="text-right font-mono font-bold tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  {formatNumber(item.volumeCbm, 3)} CBM
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="unlk-subtotal-row">
              <td colSpan={4} className="unlk-subtotal-label font-bold" style={{ border: "1.5px solid #64748b" }}>{isId ? "Total Konsinyasi" : "Consignment Total"}</td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>{formatNumber(docTotals.totalQuantity)}</td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                <div>{formatNumber(docTotals.totalNetWeightKg, 2)} Kg</div>
                <div className="text-[10px] text-slate-500 font-normal">({formatNumber(docTotals.totalNetWeightMT, 3)} MT)</div>
              </td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                <div>{formatNumber(docTotals.totalGrossWeightKg, 2)} Kg</div>
                <div className="text-[10px] text-slate-500 font-normal">({formatNumber(docTotals.totalGrossWeightMT, 3)} MT)</div>
              </td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>{formatNumber(docTotals.totalVolumeCbm, 3)} CBM</td>
            </tr>
          </tfoot>
        </table>

        {/* ROW 5: BOTTOM 50/50 SPLIT FOOTER */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-cell unlk-border-b">
              <div className="unlk-lbl">{isId ? "Informasi Tambahan" : "Additional Info"}</div>
              <div className="unlk-val">
                <b>{isId ? "Total Konsinyasi:" : "Total Consignment:"}</b> {formatNumber(docTotals.totalQuantity)} {isId ? "Kemasan Ekspor dimuat dalam kontainer FCL." : "Export Packages stuffed into FCL Container."}
              </div>
            </div>

            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Deklarasi Kemasan & Kelaiklautan (Seaworthy)" : "Packing & Seaworthy Compliance Declaration"}</div>
              <div className="unlk-bank-lines">
                <div>
                  {isId
                    ? "Dengan ini kami menyatakan bahwa barang yang disebutkan di atas dikemas dalam kemasan standar ekspor kelaiklautan dengan perlindungan mutu kargo internasional."
                    : "We hereby certify that the goods mentioned above are packed in seaworthy export packaging suitable for ocean freight transportation."}
                </div>
                <div>
                  {isId
                    ? "Semua rincian mengenai kuantitas, kemasan, serta berat kotor dan bersih telah diverifikasi dengan tepat, benar, dan sah."
                    : "All particulars concerning quantity, packaging, and gross/net weights are verified, true, and correct."}
                </div>
              </div>
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-cell unlk-border-b unlk-total-bar unlk-total-bar-stacked">
              <span className="unlk-val-bold">{isId ? "TOTAL KEMASAN:" : "TOTAL PACKAGES:"}</span>
              <span className="unlk-val-bold">
                {formatNumber(docTotals.totalQuantity)} {isId ? "KEMASAN" : "PACKAGES"} ({formatNumber(docTotals.totalGrossWeightKg, 2)} KGS)
              </span>
            </div>

            <div className="unlk-subrow-2col unlk-border-b">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Tempat & Tanggal Penerbitan" : "Place and Date of Issue"}</div>
                <div className="unlk-val-bold">MAKASSAR, INDONESIA</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Tanggal Penerbitan" : "Date of Issue"}</div>
                <div className="unlk-val-bold">08 Nov 2026</div>
              </div>
            </div>

            <div className="unlk-cell unlk-border-b">
              <div className="unlk-lbl">{isId ? "Perusahaan Penandatangan" : "Signatory Company"}</div>
              <div className="unlk-val-bold">{exporterName}</div>
            </div>

            <div className="unlk-cell unlk-sig-zone unlk-flex-fill" style={{ minHeight: "105px", padding: "6px 8px" }}>
              <div className="unlk-lbl mb-1">{isId ? "Tanda Tangan & Cap Resmi" : "Authorized Signature & Official Seal"}</div>
              <UnlkSignatureBox
                shipment={shipment}
                exporterName={exporterName}
                signatoryName={sigFull}
                signatoryRole={sigRoleText}
                onOpenSignatureModal={onOpenSignatureModal}
                update={update}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// 5. SHIPPING INSTRUCTION (SI) COMPONENT — INCODOCS / UNLK SINGLE-PAGE FORMAT
// --------------------------------------------------------------------------
function ShippingInstructionDoc({
  shipment,
  exporterName,
  exporterAddress,
  buyerName,
  buyerAddress,
  buyerCountry = "United Arab Emirates",
  buyerPicName,
  buyerPhone,
  buyerEmail,
  signatoryName,
  signatoryRole,
  vesselName,
  containerNumber,
  sealNumber,
  poNumber,
  pol,
  pod,
  incoterm,
  productName,
  hsCode,
  bagsCount,
  netWeightKgs,
  grossWeightKgs,
  totalCBM,
  isId = false,
  onOpenSignatureModal,
  update,
}: {
  shipment?: Shipment;
  exporterName: string;
  exporterAddress?: string;
  buyerName: string;
  buyerAddress: string;
  buyerCountry?: string;
  buyerPicName?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  signatoryName?: string;
  signatoryRole?: string;
  vesselName?: string;
  containerNumber?: string;
  sealNumber?: string;
  poNumber?: string;
  pol: string;
  pod: string;
  incoterm: string;
  productName: string;
  hsCode: string;
  bagsCount: number;
  netWeightKgs: number;
  grossWeightKgs: number;
  totalCBM: number;
  isId?: boolean;
  onOpenSignatureModal?: (party?: "seller" | "buyer") => void;
  update?: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
}) {
  const fullBuyerAddress =
    buyerCountry && !buyerAddress.toLowerCase().includes(buyerCountry.toLowerCase())
      ? `${buyerAddress}, ${buyerCountry}`
      : buyerAddress;

  const sigFull = signatoryName || "Muhajirin Fatona";
  const sigRoleText = signatoryRole || (isId ? "Direktur Ekspor" : "Export Director");

  const rawVessel = vesselName || "KMTC SHIMIZU V.2611N";
  const vParts = rawVessel.split(/\s+V\./i);
  const vesselOnly = vParts[0] || rawVessel;
  const voyageOnly = vParts[1] ? `V.${vParts[1]}` : "V.2611N";

  const docLineItems = calculateDocumentItems(shipment || {});
  const docTotals = calculateDocumentTotals(docLineItems, "USD");

  return (
    <div className="doc-content-wrapper unlk-doc-wrapper">
      <DocTitleBanner
        title={isId ? "INSTRUKSI PENGAPALAN (SHIPPING INSTRUCTION)" : "SHIPPING INSTRUCTION (SI)"}
        themeColor={shipment?.letterheadLayout === "geometric" ? shipment?.letterheadDividerColor : undefined}
      />

      <div className="unlk-trade-form">
        {/* ROW 1: Shipper / Exporter (Left 50%) | Pages + SI No/Date + Booking/Contract Ref (Right 50%) */}
        <div className="unlk-row-50-50">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Pengirim / Eksportir (Shipper / Exporter)" : "Shipper / Exporter (To appear on B/L)"}</div>
            <div className="unlk-val-bold">{exporterName}</div>
            <div className="unlk-val">
              {exporterAddress || "Jl. Adiyaksa Baru No. 1B, Kec. Panakkukang, Kota Makassar, Sulawesi Selatan 90231 – Indonesia"}
            </div>
            <div className="unlk-val">
              Tel: +62 812-3456-7890 | Email: official@indicoexport.com
            </div>
            <div className="unlk-val" style={{ color: "#334155", fontWeight: 600, marginTop: "2px" }}>
              {isId ? "Narahubung:" : "Contact Person:"} {sigFull} ({sigRoleText})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Nomor & Tanggal SI" : "SI Number & Date"}</div>
                <div className="unlk-val-bold" style={{ whiteSpace: "nowrap" }}>SI/IEI/XI/2026/001</div>
                <div className="unlk-val" style={{ color: "#475569", fontWeight: 600, marginTop: "2px", whiteSpace: "nowrap" }}>
                  {isId ? "Tanggal: 16 Nov 2026" : "Date: 16 Nov 2026"}
                </div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Kepada (Forwarder / Pelayaran)" : "To (Forwarder / Shipping Line)"}</div>
                <div className="unlk-val-bold">PT. Samudera Logistik Nusantara</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Referensi Kontrak / Faktur" : "Contract / Invoice Ref"}</div>
                <div className="unlk-val-bold">INV/IEI-DXB/XI/2026/001</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Referensi Pembeli" : "Buyer Reference"}</div>
                <div className="unlk-val-bold">{poNumber || shipment?.poNumber || "ABF/LOI/2026/108"}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 2: Consignee (Left 50%) | Method of Dispatch & Vessel (Right 50% - replaces duplicate Notify Party) */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-cell unlk-border-r">
            <div className="unlk-lbl">{isId ? "Penerima Barang (Consignee)" : "Consignee (To appear on B/L)"}</div>
            <div className="unlk-val-bold">{buyerName}</div>
            <div className="unlk-val">{fullBuyerAddress}</div>
            <div className="unlk-val">
              Tel: {buyerPhone || "+971 4 223 4567"} | Email: {buyerEmail || "procurement@albarakahfoods.ae"}
            </div>
            <div className="unlk-val" style={{ color: "#334155", fontWeight: 600, marginTop: "2px" }}>
              {isId ? "Kontak:" : "Contact:"} {buyerPicName || "Mr. Tariq Al-Mansoor"} ({buyerPhone || "+971 4 223 4567"})
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Metode Pengiriman" : "Method of Dispatch"}</div>
                <div className="unlk-val-bold">{isId ? "Muatan Laut (Ocean FCL)" : "Sea Freight (FCL)"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Jenis Pengapalan" : "Type of Shipment"}</div>
                <div className="unlk-val-bold">1 x 20&apos; FCL Food-Grade</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Kapal / Pesawat" : "Vessel / Aircraft"}</div>
                <div className="unlk-val-bold">{vesselOnly}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Nomor Pelayaran / ETD" : "Voyage No / ETD"}</div>
                <div className="unlk-val-bold">{voyageOnly} (ETD: 21 Nov 2026)</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: Ports & Container Grid (Left 50%) | B/L Terms & Origin/Destination (Right 50%) */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Pelabuhan Muat" : "Port of Loading"}</div>
                <div className="unlk-val-bold">{pol}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Pelabuhan Bongkar" : "Port of Discharge"}</div>
                <div className="unlk-val-bold">{pod}</div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Nomor Kontainer / Segel" : "Container / Seal No"}</div>
                <div className="unlk-val-bold">{containerNumber || "TGHU 2468135"} / {sealNumber || "IDMKS998877"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Mode Muat (Stuffing Mode)" : "Stuffing Mode"}</div>
                <div className="unlk-val-bold">1 x 20&apos; GP Food-Grade (CY / CY)</div>
              </div>
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-subrow-2col unlk-border-b unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Jenis Bill of Lading" : "Type of Bill of Lading"}</div>
                <div className="unlk-val-bold">{isId ? "Set Lengkap (3/3) Asli Clean on Board" : "Full Set (3/3) Original Clean on Board"}</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Syarat Uang Tambang (Freight Terms)" : "Freight Terms"}</div>
                <div className="unlk-val-bold">
                  {incoterm === "FOB"
                    ? (isId ? "ONGKOS DIBAYAR DI TUJUAN (FREIGHT COLLECT)" : "FREIGHT COLLECT")
                    : (isId ? "ONGKOS DIBAYAR DI MUKA (FREIGHT PREPAID)" : "FREIGHT PREPAID")}
                </div>
              </div>
            </div>

            <div className="unlk-subrow-2col unlk-flex-fill">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Negara Asal Barang" : "Country of Origin of Goods"}</div>
                <div className="unlk-val-bold">Indonesia</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Negara Tujuan Akhir" : "Country of Final Destination"}</div>
                <div className="unlk-val-bold">{buyerCountry || "United Arab Emirates"}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 4: CARGO DESCRIPTION TABLE (INSTITUTIONAL MULTI-ITEM ENGINE) */}
        <table className="unlk-items-table font-sans">
          <thead>
            <tr className="bg-slate-50 text-[11px]">
              <th style={{ width: "5%", border: "1.5px solid #64748b" }} className="text-center unlk-col-no">No</th>
              <th style={{ width: "9%", border: "1.5px solid #64748b" }} className="text-center">{isId ? "Kode HS" : "HS Code"}</th>
              <th style={{ width: "14%", border: "1.5px solid #64748b" }}>{isId ? "Tanda & Nomor Kemasan" : "Marks & Numbers"}</th>
              <th style={{ width: "22%", border: "1.5px solid #64748b" }}>{isId ? "Uraian Barang (Pada B/L)" : "Description of Goods (On B/L)"}</th>
              <th style={{ width: "17%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Jumlah Kemasan" : "No. of Pkgs"}</th>
              <th style={{ width: "17%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Berat Kotor" : "Gross Wt"}</th>
              <th style={{ width: "16%", border: "1.5px solid #64748b" }} className="text-right">{isId ? "Ukuran (CBM)" : "Meas. (CBM)"}</th>
            </tr>
          </thead>
          <tbody>
            {docLineItems.map((item, idx) => (
              <tr key={idx} className="unlk-item-main-row text-xs">
                <td className="text-center font-mono text-xs tabular-nums text-slate-600 unlk-col-no" style={{ border: "1.5px solid #64748b" }}>
                  {idx + 1}
                </td>
                <td className="text-center font-mono font-bold text-xs tabular-nums text-slate-800" style={{ border: "1.5px solid #64748b" }}>
                  {item.hsCode}
                </td>
                <td style={{ border: "1.5px solid #64748b" }}>
                  <div className="unlk-val-bold">{item.marksAndNumbers}</div>
                  <div className="unlk-item-spec">{pod.split(",")[0] || "DUBAI"} - {buyerCountry || "UAE"}</div>
                  <div className="unlk-item-spec">MADE IN INDONESIA</div>
                </td>
                <td style={{ border: "1.5px solid #64748b" }}>
                  <div className="unlk-val-bold">{item.description.toUpperCase()}</div>
                  <div className="unlk-item-spec">
                    • {item.packagingType} ({item.unit}) · Net: {formatNumber(item.netWeightKg)} Kg
                  </div>
                  <div className="unlk-item-spec">
                    • {isId ? "Clean on Board, Dimuat di Bawah Geladak dalam Kontainer FCL." : "Clean on Board, Stowed Under Deck in FCL Container."}
                  </div>
                </td>
                <td className="text-right font-mono font-semibold tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  {formatNumber(item.quantity)} {item.unit.toUpperCase()}
                </td>
                <td className="text-right font-mono font-semibold tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  {formatNumber(item.grossWeightKg, 2)} KGS
                </td>
                <td className="text-right font-mono font-bold tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>
                  {formatNumber(item.volumeCbm, 3)} CBM
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="unlk-subtotal-row">
              <td colSpan={4} className="unlk-subtotal-label font-bold" style={{ border: "1.5px solid #64748b" }}>{isId ? "Total Konsinyasi" : "Consignment Total"}</td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>{formatNumber(docTotals.totalQuantity)} {isId ? "KEMASAN" : "PKGS"}</td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>{formatNumber(docTotals.totalGrossWeightKg, 2)} KGS</td>
              <td className="text-right font-bold font-mono tabular-nums text-xs" style={{ border: "1.5px solid #64748b" }}>{formatNumber(docTotals.totalVolumeCbm, 3)} CBM</td>
            </tr>
          </tfoot>
        </table>

        {/* ROW 5: BOTTOM 50/50 SPLIT FOOTER */}
        <div className="unlk-row-50-50 unlk-border-t">
          <div className="unlk-col-stack unlk-border-r">
            <div className="unlk-cell unlk-flex-fill">
              <div className="unlk-lbl">{isId ? "Instruksi Khusus Dokumen & Penanganan" : "Special Documentary & Handling Instructions"}</div>
              <div className="unlk-bank-lines">
                <div>1. {isId ? "Terbitkan Set Lengkap (3/3) Asli Clean on Board Ocean B/L + 3 Salinan Non-Negotiable." : "Issue Full Set (3/3) Original Clean on Board Ocean B/L + 3 Non-Negotiable Copies."}</div>
                <div>2. {isId ? `Ketentuan Freight: ${incoterm === "FOB" ? "FREIGHT COLLECT" : "FREIGHT PREPAID"} (${incoterm} Makassar, Incoterms® 2020).` : `Freight Term: ${incoterm === "FOB" ? "FREIGHT COLLECT" : "FREIGHT PREPAID"} (${incoterm} Makassar, Incoterms® 2020).`}</div>
                <div>3. {isId ? "Kontainer: Bersih, Kering, Tidak Berbau, Standar Food-Grade 20ft GP Container sesuai untuk bahan pangan." : "Container: Clean, Dry, Odorless, Food-Grade 20ft GP Container suitable for foodstuff."}</div>
                <div>4. {isId ? "Kirim Draf B/L & Draf PEB untuk verifikasi sebelum penerbitan final." : "Send Draft B/L & Draft PEB for verification prior to final issuance."}</div>
              </div>
            </div>
          </div>

          <div className="unlk-col-stack">
            <div className="unlk-cell unlk-border-b unlk-total-bar unlk-total-bar-stacked">
              <span className="unlk-val-bold">{isId ? "TOTAL KARGO:" : "TOTAL CARGO:"}</span>
              <span className="unlk-val-bold">
                {formatNumber(docTotals.totalQuantity)} {isId ? "KEMASAN" : "PACKAGES"} | {formatNumber(docTotals.totalGrossWeightKg, 2)} KGS | {formatNumber(docTotals.totalVolumeCbm, 3)} CBM
              </span>
            </div>

            <div className="unlk-subrow-2col unlk-border-b">
              <div className="unlk-cell unlk-border-r">
                <div className="unlk-lbl">{isId ? "Tempat & Tanggal Penerbitan" : "Place and Date of Issue"}</div>
                <div className="unlk-val-bold">MAKASSAR, INDONESIA</div>
              </div>
              <div className="unlk-cell">
                <div className="unlk-lbl">{isId ? "Tanggal Penerbitan" : "Date of Issue"}</div>
                <div className="unlk-val-bold">16 Nov 2026</div>
              </div>
            </div>

            <div className="unlk-cell unlk-border-b">
              <div className="unlk-lbl">{isId ? "Perusahaan Penandatangan" : "Signatory Company"}</div>
              <div className="unlk-val-bold">{exporterName}</div>
            </div>

            <div className="unlk-cell unlk-sig-zone unlk-flex-fill" style={{ minHeight: "105px", padding: "6px 8px" }}>
              <div className="unlk-lbl mb-1">{isId ? "Tanda Tangan & Cap Resmi" : "Authorized Signature & Official Seal"}</div>
              <UnlkSignatureBox
                shipment={shipment}
                exporterName={exporterName}
                signatoryName={sigFull}
                signatoryRole={sigRoleText}
                onOpenSignatureModal={onOpenSignatureModal}
                update={update}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------
// Collapsible Document Settings Panel
// --------------------------------------------------------------------------
function DocumentSettings({
  shipment,
  update,
  onLetterheadImage,
  onClose,
}: {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  onLetterheadImage: (file?: File) => void;
  onClose: () => void;
}) {
  const [settingsTab, setSettingsTab] = useState<"kop" | "content">("kop");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isId = shipment.previewLanguage === "Bahasa Indonesia";

  const templates: { name: DocumentTemplate; badge: string; detail: string }[] = [
    {
      name: "Corporate Clean",
      badge: "Modern & Direkomendasikan",
      detail: "Identitas korporat modern dengan header navy pekat, badge pabean jelas, dan hierarki data elegan.",
    },
    {
      name: "Classic Trade",
      badge: "Standar Perbankan / L/C",
      detail: "Format formal perbankan dengan border terstruktur ketat, garis ganda, dan kepatuhan ICC UCP 600.",
    },
    {
      name: "Minimal",
      badge: "Kontemporer Ringkas",
      detail: "Desain ringkas kontemporer dengan hairline borders, optimal whitespace, dan tipografi Swiss bersih.",
    },
  ];

  const changeLanguage = (value: string) => {
    update("previewLanguage", value as PreviewLanguage);
    update("documentReviewed", false);
  };

  return (
    <section className="doc-settings-panel">
      <div className="doc-settings-top">
        <div>
          <div className="doc-settings-eyebrow">
            <SlidersHorizontal size={13} />
            <span>PENGATURAN KOP SURAT & EDIT ISI DOKUMEN EKSPOR</span>
          </div>
          <h3 className="doc-settings-heading">Konfigurasi Identitas Resmi, Penandatangan & Data Dokumen</h3>
          <p className="doc-settings-sub">
            Atur nama & jabatan penandatangan eksportir, kop surat & logo, ukuran kertas, serta sesuaikan data buyer, kontainer, dan pengapalan sesuai request transaksi.
          </p>
        </div>
        <button
          type="button"
          className="doc-settings-close-btn"
          onClick={onClose}
          aria-label="Tutup pengaturan"
        >
          <X size={15} /> Tutup
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="doc-settings-tabs-nav">
        <button
          type="button"
          className={`doc-settings-nav-tab ${settingsTab === "kop" ? "active" : ""}`}
          onClick={() => setSettingsTab("kop")}
        >
          <SlidersHorizontal size={14} />
          <span>1. Setelan Kop, Format Kertas & Penandatangan</span>
        </button>
        <button
          type="button"
          className={`doc-settings-nav-tab ${settingsTab === "content" ? "active" : ""}`}
          onClick={() => setSettingsTab("content")}
        >
          <FileText size={14} />
          <span>2. Edit Isi Dokumen & Permintaan Buyer</span>
          <span className="doc-settings-tab-badge">Permintaan Buyer / Transaksi</span>
        </button>
      </div>

      {settingsTab === "kop" ? (
        <div className="doc-settings-columns">
          {/* Kolom 1: Format Kertas & Bahasa */}
          <div className="doc-settings-card">
            <div className="doc-settings-card-header">
              <h4>1. Format Kertas & Output</h4>
              <p>Spesifikasi cetak fisik dan bahasa tampilan dokumen.</p>
            </div>
            <div className="doc-settings-card-fields">
              <SelectField
                label="Ukuran Kertas Dokumen (Tersedia juga di Toolbar Word)"
                value={shipment.paperSize}
                onChange={(value) => update("paperSize", value as PaperSize)}
              >
                <option value="A4">A4 · 210 × 297 mm (Standar Internasional ISO)</option>
                <option value="Letter">US Letter · 8.5 × 11 in (Standar Amerika)</option>
                <option value="Legal">US Legal · 8.5 × 14 in (Panjang)</option>
                <option value="Folio">Folio / F4 · 8.5 × 13 in (Standar Bisnis & Ekspor RI)</option>
                <option value="Executive">Executive · 7.25 × 10.5 in</option>
                <option value="A3">A3 · 297 × 420 mm (Format Lebar ISO)</option>
                <option value="A5">A5 · 148 × 210 mm (Format Ringkas ISO)</option>
                <option value="B4">B4 JIS · 257 × 364 mm (Standar Jepang)</option>
                <option value="B5">B5 JIS · 182 × 257 mm (Standar Jepang)</option>
                <option value="Tabloid">Tabloid · 11 × 17 in (Ledger ANSI B)</option>
                <option value="Statement">Statement · 5.5 × 8.5 in (Half Letter)</option>
              </SelectField>

              <SelectField
                label="Orientasi Kertas"
                value={shipment.documentOrientation}
                onChange={(value) => update("documentOrientation", value as DocumentOrientation)}
              >
                <option value="Portrait">Portrait · Default (Standar Invoice & PL)</option>
                <option value="Landscape">Landscape · Horizontal (Untuk tabel lebar)</option>
              </SelectField>

              <SelectField
                label="Bahasa Dokumen"
                value={shipment.previewLanguage}
                onChange={changeLanguage}
              >
                <option value="English">English · Standar Resmi Ekspor Global</option>
                <option value="Bahasa Indonesia">Bahasa Indonesia · Pratinjau Internal</option>
              </SelectField>

              <SelectField
                label="Format Halaman Sales Contract (SC)"
                value={shipment.contractLayout || "1-page"}
                onChange={(value) => update("contractLayout", value as "1-page" | "2-page")}
              >
                <option value="1-page">Pas 1 Lembar Eksekutif (Standar Resmi · Pasal 1 s/d 6)</option>
                <option value="2-page">2 Lembar Komprehensif (Format Legal ICC · Pasal 1 s/d 10)</option>
              </SelectField>

              <SelectField
                label="Format File Unduhan Bawaan"
                value={shipment.defaultExportFormat || "pdf"}
                onChange={(value) => update("defaultExportFormat", value as any)}
              >
                <option value="pdf">PDF (.pdf) · Format Cetak Resmi Vector</option>
                <option value="docx">Microsoft Word (.docx) · Dokumen Editable Kontrak</option>
                <option value="xlsx">Microsoft Excel (.xlsx) · Spreadsheet Rincian & Logistik</option>
                <option value="html">Web Standalone (.html) · Buka Offline di Browser</option>
                <option value="txt">Plain Text (.txt) · Teks Bersih untuk Email / ERP</option>
              </SelectField>

              <div className="doc-settings-note">
                Dokumen ekspor (PI, SC, CI, PL, SI) dicetak dalam <b>English</b> sesuai ketentuan perdagangan internasional (ICC Incoterms & Kepabeanan).
              </div>
            </div>
          </div>

          {/* Kolom 2: Identitas Eksportir & Penandatangan */}
          <div className="doc-settings-card">
            <div className="doc-settings-card-header">
              <h4>2. Identitas Eksportir & Penandatangan</h4>
              <p>Nama legal perusahaan, pejabat penandatangan resmi, dan pelabuhan muat.</p>
            </div>
            <div className="doc-settings-card-fields">
              <Field
                label="Nama Perusahaan Eksportir"
                value={shipment.exporter}
                placeholder="Contoh: PT. INDICO EXPORT INDONESIA"
                onChange={(value) => update("exporter", value)}
              />

              <Field
                label="Nama Penandatangan Eksportir"
                value={shipment.signatoryName ?? "Muhajirin Fatona"}
                placeholder="Contoh: Muhajirin Fatona"
                onChange={(value) => update("signatoryName", value)}
              />

              <Field
                label="Jabatan Penandatangan"
                value={shipment.signatoryRole ?? (isId ? "Direktur Ekspor" : "Export Director")}
                placeholder="Contoh: Export Director / Direktur Ekspor"
                onChange={(value) => update("signatoryRole", value)}
              />

              <Field
                label="Pelabuhan Muat / Port of Loading (POL)"
                value={shipment.namedPlace}
                placeholder="Contoh: Makassar New Port, South Sulawesi, Indonesia"
                onChange={(value) => update("namedPlace", value)}
              />

              <Field
                label="Alamat Lengkap Kop Surat"
                value={shipment.letterheadText}
                placeholder="Jl. Adiyaksa Baru No. 1B, Makassar..."
                onChange={(value) => update("letterheadText", value)}
              />

              <Field
                label="Kontak Kop Surat (Telp, Email, Website)"
                value={shipment.exporterContact || "Telp: +62 812 3456 7890 · Email: official@indicoexport.com"}
                placeholder="Telp: +62 812 3456 7890 · Email: official@indicoexport.com"
                onChange={(value) => update("exporterContact", value)}
              />

              {/* Custom Logo Upload Dropzone */}
              <div className="doc-logo-field">
                <label className="field-label">Logo Resmi Perusahaan Eksportir</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => onLetterheadImage(e.target.files?.[0])}
                />
                {shipment.letterheadImage ? (
                  <div className="doc-logo-active-card">
                    <div className="doc-logo-preview-thumb">
                      <img src={shipment.letterheadImage} alt="Logo Perusahaan Aktif" />
                    </div>
                    <div className="doc-logo-meta">
                      <b>Logo Resmi Terpasang</b>
                      <small>Disematkan otomatis pada kop surat dokumen</small>
                      <div className="doc-logo-btn-row">
                        <button
                          type="button"
                          className="doc-logo-change-btn"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Ganti File
                        </button>
                        <button
                          type="button"
                          className="doc-logo-delete-btn"
                          onClick={() => update("letterheadImage", "")}
                        >
                          <Trash2 size={13} /> Hapus
                        </button>
                      </div>

                      {/* Scale / Ukuran Logo Slider & Presets */}
                      <div className="doc-logo-scale-control" style={{ marginTop: "12px", paddingTop: "8px", borderTop: "1px dashed #cbd5e1" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#334155" }}>
                            Skala / Ukuran Logo:
                          </span>
                          <span style={{ fontSize: "12px", fontWeight: 700, color: "#0284c7" }}>
                            {shipment.letterheadLogoScale ?? 100}%
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <button
                            type="button"
                            className="doc-logo-scale-btn"
                            onClick={() => {
                              const cur = shipment.letterheadLogoScale ?? 100;
                              update("letterheadLogoScale", Math.max(40, cur - 10));
                            }}
                            style={{
                              width: "24px",
                              height: "24px",
                              border: "1px solid #cbd5e1",
                              background: "#fff",
                              borderRadius: "4px",
                              fontWeight: "bold",
                              cursor: "pointer",
                            }}
                            title="Perkecil logo (-10%)"
                          >
                            -
                          </button>
                          <input
                            type="range"
                            min="40"
                            max="200"
                            step="5"
                            value={shipment.letterheadLogoScale ?? 100}
                            onChange={(e) => update("letterheadLogoScale", Number(e.target.value))}
                            style={{ flex: 1, accentColor: "#0284c7", cursor: "pointer" }}
                          />
                          <button
                            type="button"
                            className="doc-logo-scale-btn"
                            onClick={() => {
                              const cur = shipment.letterheadLogoScale ?? 100;
                              update("letterheadLogoScale", Math.min(200, cur + 10));
                            }}
                            style={{
                              width: "24px",
                              height: "24px",
                              border: "1px solid #cbd5e1",
                              background: "#fff",
                              borderRadius: "4px",
                              fontWeight: "bold",
                              cursor: "pointer",
                            }}
                            title="Perbesar logo (+10%)"
                          >
                            +
                          </button>
                        </div>
                        <div style={{ display: "flex", gap: "4px", marginTop: "6px" }}>
                          {[60, 80, 100, 120, 150].map((scaleVal) => (
                            <button
                              key={scaleVal}
                              type="button"
                              onClick={() => update("letterheadLogoScale", scaleVal)}
                              style={{
                                flex: 1,
                                fontSize: "10px",
                                padding: "2px 0",
                                border: (shipment.letterheadLogoScale ?? 100) === scaleVal ? "1px solid #0284c7" : "1px solid #e2e8f0",
                                background: (shipment.letterheadLogoScale ?? 100) === scaleVal ? "#e0f2fe" : "#f8fafc",
                                color: (shipment.letterheadLogoScale ?? 100) === scaleVal ? "#0369a1" : "#475569",
                                borderRadius: "4px",
                                fontWeight: (shipment.letterheadLogoScale ?? 100) === scaleVal ? 700 : 500,
                                cursor: "pointer",
                              }}
                            >
                              {scaleVal}%
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className="doc-logo-dropzone"
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="dropzone-icon-circle">
                      <UploadCloud size={20} />
                    </div>
                    <div className="dropzone-text-group">
                      <span className="dropzone-title">Klik untuk unggah logo resmi perusahaan</span>
                      <span className="dropzone-hint">Format PNG, JPG, atau WEBP · Maksimal 2 MB</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Kolom 3: Template Gallery */}
          <div className="doc-settings-card">
            <div className="doc-settings-card-header">
              <h4>3. Gaya Desain Template Eksekutif</h4>
              <p>Pilih gaya estetika dokumen yang sesuai dengan profil perusahaan.</p>
            </div>
            <div className="doc-template-list">
              {templates.map((tpl) => {
                const isSelected = shipment.documentTemplate === tpl.name;
                return (
                  <button
                    key={tpl.name}
                    type="button"
                    className={`doc-template-option-card ${isSelected ? "selected" : ""}`}
                    onClick={() => update("documentTemplate", tpl.name)}
                  >
                    <div className="tpl-option-header">
                      <span className="tpl-name">{tpl.name}</span>
                      <span className={`tpl-badge ${isSelected ? "active" : ""}`}>
                        {tpl.badge}
                      </span>
                    </div>
                    <p className="tpl-detail">{tpl.detail}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Tab 2: Edit Isi Dokumen & Permintaan Buyer */
        <div className="doc-settings-columns">
          {/* Kolom 1: Data Pembeli / Buyer */}
          <div className="doc-settings-card">
            <div className="doc-settings-card-header">
              <h4>1. Permintaan & Data Buyer (Penerima)</h4>
              <p>Identitas importir, alamat kantor, dan narahubung pemesan.</p>
            </div>
            <div className="doc-settings-card-fields">
              <Field
                label="Nama Perusahaan Buyer"
                value={shipment.buyer}
                placeholder="Contoh: AL BARAKAH FOODSTUFF TRADING LLC"
                onChange={(value) => update("buyer", value)}
              />
              <Field
                label="Alamat Lengkap Buyer / Consignee"
                value={shipment.buyerAddress || shipment.destination}
                placeholder="P.O. Box 112233, Al Ras Area, Deira, Dubai"
                onChange={(value) => update("buyerAddress", value)}
              />
              <Field
                label="Negara Buyer"
                value={shipment.buyerCountry}
                placeholder="Contoh: United Arab Emirates"
                onChange={(value) => update("buyerCountry", value)}
              />
              <Field
                label="Nama Narahubung / PIC Buyer"
                value={shipment.buyerPicName || "Tariq Al-Mansoor"}
                placeholder="Contoh: Mr. Tariq Al-Mansoor"
                onChange={(value) => update("buyerPicName", value)}
              />
              <Field
                label="Jabatan Narahubung Buyer"
                value={shipment.buyerPicRole || "Procurement Director"}
                placeholder="Contoh: Procurement Director"
                onChange={(value) => update("buyerPicRole", value)}
              />
              <Field
                label="No. Telepon Buyer"
                value={shipment.buyerPhone || "+971 4 223 4567"}
                placeholder="+971 4 223 4567"
                onChange={(value) => update("buyerPhone", value)}
              />
              <Field
                label="Email Buyer"
                value={shipment.buyerEmail || "procurement@albarakahfoods.ae"}
                placeholder="buyer@domain.com"
                onChange={(value) => update("buyerEmail", value)}
              />
            </div>
          </div>

          {/* Kolom 2: Nomor Transaksi & Syarat Pembayaran */}
          <div className="doc-settings-card">
            <div className="doc-settings-card-header">
              <h4>2. Referensi PO & Syarat Pembayaran</h4>
              <p>Nomor PO pesanan buyer, termin pembayaran, dan rekening eksportir.</p>
            </div>
            <div className="doc-settings-card-fields">
              <Field
                label="No. PO / Referensi Buyer (Buyer Ref)"
                value={shipment.poNumber || "ABF/LOI/2026/108"}
                placeholder="Contoh: ABF/LOI/2026/108"
                onChange={(value) => update("poNumber", value)}
              />
              <Field
                label="Syarat Pembayaran (Payment Terms)"
                value={shipment.paymentTerms || "Telegraphic Transfer (T/T) - 50% Advance Payment, 50% against Copy of B/L"}
                placeholder="Contoh: 50% DP / 50% against Copy of B/L"
                onChange={(value) => update("paymentTerms", value)}
              />
              <Field
                label="Nama Bank Eksportir"
                value={shipment.bankName || "PT. Bank Mandiri (Persero) Tbk"}
                placeholder="Contoh: PT. Bank Mandiri (Persero) Tbk"
                onChange={(value) => update("bankName", value)}
              />
              <Field
                label="Alamat Cabang Bank Eksportir"
                value={shipment.bankAddress || "Jl. Boulevard, Panakkukang, Makassar, South Sulawesi, Indonesia"}
                placeholder="Contoh: Jl. Boulevard, Panakkukang, Makassar"
                onChange={(value) => update("bankAddress", value)}
              />
              <Field
                label="Nomor Rekening Bank"
                value={shipment.bankAccountNo || "152-00-9876543-2"}
                placeholder="Contoh: 152-00-9876543-2"
                onChange={(value) => update("bankAccountNo", value)}
              />
              <Field
                label="Kode SWIFT Bank"
                value={shipment.bankSwift || "BMRIIDJA"}
                placeholder="Contoh: BMRIIDJA"
                onChange={(value) => update("bankSwift", value)}
              />
              <Field
                label="Klausul / Ketentuan Tambahan Kontrak (Opsional / Permintaan Khusus)"
                value={shipment.contractSpecialTerms || ""}
                placeholder="Kosongkan jika kontrak standar 1 lembar (Pasal 1-6). Isi bila ada penambahan pasal dari buyer/eksportir (otomatis terbit sebagai Pasal 7 & mengalir ke lembar ke-2 jika panjang)."
                onChange={(value) => update("contractSpecialTerms", value)}
              />
            </div>
          </div>

          {/* Kolom 3: Logistik Pengapalan & Kontainer */}
          <div className="doc-settings-card">
            <div className="doc-settings-card-header">
              <h4>3. Logistik Pengapalan & Kontainer</h4>
              <p>Rute pelabuhan, nama kapal pengangkut, nomor kontainer dan segel.</p>
            </div>
            <div className="doc-settings-card-fields">
              <Field
                label="Nama Kapal & Voyage (Vessel / Voyage)"
                value={shipment.vesselName || shipment.bookingNumber || "KMTC SHIMIZU V.2611N"}
                placeholder="Contoh: KMTC SHIMIZU V.2611N"
                onChange={(value) => {
                  update("vesselName", value);
                  update("bookingNumber", value);
                }}
              />
              <Field
                label="Nomor Kontainer"
                value={shipment.containerNumber || "TGHU 2468135"}
                placeholder="Contoh: TGHU 2468135"
                onChange={(value) => update("containerNumber", value)}
              />
              <Field
                label="Nomor Segel (Seal No.)"
                value={shipment.sealNumber || "IDMKS998877"}
                placeholder="Contoh: IDMKS998877"
                onChange={(value) => update("sealNumber", value)}
              />
              <Field
                label="Pelabuhan Bongkar / Port of Discharge (POD)"
                value={shipment.destination || "Jebel Ali Port, Dubai, UAE"}
                placeholder="Contoh: Jebel Ali Port, Dubai, UAE"
                onChange={(value) => update("destination", value)}
              />
              <Field
                label="Pelabuhan Muat / Port of Loading (POL)"
                value={shipment.namedPlace || "Makassar New Port, South Sulawesi, Indonesia"}
                placeholder="Contoh: Makassar New Port, South Sulawesi, Indonesia"
                onChange={(value) => update("namedPlace", value)}
              />
              <div className="doc-settings-note">
                <b>Sinkronisasi Otomatis:</b> Setiap penyesuaian data buyer, PO, syarat pembayaran, kapal, dan kontainer langsung terhubung dan terbit di ke-5 dokumen ekspor secara serempak.
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
