import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileUp,
  Info,
  RefreshCw,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Shipment, DocumentType } from "@shared/shipment";
import {
  screenExportDocument,
  type DocumentScreeningReport,
  type ScreeningFinding,
  type ScreeningFixAction,
  type ScreeningSeverity,
} from "@/lib/documentAiScreening";

interface DocumentAiScreeningModalProps {
  isOpen: boolean;
  onClose: () => void;
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  selectedDocument: DocumentType;
  isId?: boolean;
  requireUploadFirst?: boolean;
  onOpenMasterData?: () => void;
  onEnableEditMode?: () => void;
}

const SEVERITY_ORDER: Record<ScreeningSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
  pass: 3,
};

function readCurrentPaperText(): string {
  if (typeof document === "undefined") return "";
  const paperEl = document.querySelector(".paper-document");
  return paperEl ? paperEl.textContent || "" : "";
}

function replaceTypoInPaperDom(patternSource: string, replacement: string): number {
  if (typeof document === "undefined") return 0;
  const paperEl = document.querySelector(".paper-document");
  if (!paperEl) return 0;
  const regex = new RegExp(patternSource, "gi");
  const walker = document.createTreeWalker(paperEl, NodeFilter.SHOW_TEXT);
  let replacedCount = 0;
  let node = walker.nextNode();
  while (node) {
    const val = node.nodeValue || "";
    if (regex.test(val)) {
      regex.lastIndex = 0;
      node.nodeValue = val.replace(regex, replacement);
      replacedCount++;
    }
    regex.lastIndex = 0;
    node = walker.nextNode();
  }
  return replacedCount;
}

const AUDIT_DOC_OPTIONS: {
  id: string;
  label: string;
  group: "exporter" | "third_party";
  docType: DocumentType;
}[] = [
  { id: "Proforma Invoice", label: "Proforma Invoice", group: "exporter", docType: "Proforma Invoice" },
  { id: "Sales Contract", label: "Sales Contract", group: "exporter", docType: "Sales Contract" },
  { id: "Commercial Invoice", label: "Commercial Invoice", group: "exporter", docType: "Commercial Invoice" },
  { id: "Packing List", label: "Packing List", group: "exporter", docType: "Packing List" },
  { id: "Shipping Instruction", label: "Shipping Instruction (SI)", group: "exporter", docType: "Shipping Instruction" },
  { id: "Quotation", label: "Quotation / Penawaran", group: "exporter", docType: "Quotation" },
  { id: "Introduction Letter", label: "Introduction Letter", group: "exporter", docType: "Introduction Letter" },
  { id: "Bill of Lading", label: "Bill of Lading (B/L) — Pelayaran", group: "third_party", docType: "Bill of Lading" },
  { id: "Certificate of Origin", label: "e-SKA / Certificate of Origin (COO)", group: "third_party", docType: "Certificate of Origin" },
  { id: "PEB", label: "PEB (Pemberitahuan Ekspor Barang) — DJBC", group: "third_party", docType: "Shipping Instruction" },
  { id: "Phytosanitary", label: "Sertifikat Karantina / Phytosanitary", group: "third_party", docType: "Certificate of Origin" },
  { id: "Fumigasi", label: "Sertifikat Fumigasi (ISPM-15)", group: "third_party", docType: "Certificate of Origin" },
  { id: "COA", label: "Certificate of Analysis (COA) — Lab", group: "third_party", docType: "Commercial Invoice" },
  { id: "Asuransi", label: "Polis Asuransi Kargo Laut", group: "third_party", docType: "Commercial Invoice" },
];

export function DocumentAiScreeningModal({
  isOpen,
  onClose,
  shipment,
  update,
  selectedDocument,
  isId = false,
  requireUploadFirst = false,
  onOpenMasterData,
  onEnableEditMode,
}: DocumentAiScreeningModalProps) {
  const [auditDocId, setAuditDocId] = useState<string>(selectedDocument);
  const [customDocText, setCustomDocText] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [showPasteBox, setShowPasteBox] = useState<boolean>(false);
  const [auditReady, setAuditReady] = useState<boolean>(!requireUploadFirst);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeAuditOption =
    AUDIT_DOC_OPTIONS.find((opt) => opt.id === auditDocId) ?? AUDIT_DOC_OPTIONS[0];
  const effectiveAuditText = customDocText.trim() || readCurrentPaperText();

  const [filterSeverity, setFilterSeverity] = useState<"all" | "error" | "warning" | "pass">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [report, setReport] = useState<DocumentScreeningReport>(() =>
    screenExportDocument(shipment, activeAuditOption.docType, effectiveAuditText, isId),
  );
  const [isRescreening, setIsRescreening] = useState(false);

  // Sinkronkan pilihan dokumen saat modal dibuka
  useEffect(() => {
    if (!isOpen) return;
    setAuditDocId(selectedDocument);
    setUploadedFileName("");
    setCustomDocText("");
    setShowPasteBox(false);
    setAuditReady(!requireUploadFirst);
  }, [isOpen, selectedDocument, requireUploadFirst]);

  // Segarkan hasil audit setiap kali modal dibuka, dokumen diganti, atau teks unggahan berubah
  useEffect(() => {
    if (!isOpen) return;
    setFilterSeverity("all");
    setExpandedId(null);
    setReport(
      screenExportDocument(
        shipment,
        activeAuditOption.docType,
        customDocText.trim() || readCurrentPaperText(),
        isId,
      ),
    );
  }, [isOpen, shipment, activeAuditOption.docType, customDocText, isId]);

  // Tutup modal dengan tombol Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const sortedFindings = useMemo(() => {
    return [...report.findings].sort(
      (a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9),
    );
  }, [report.findings]);

  const filteredFindings = useMemo(() => {
    if (filterSeverity === "all") return sortedFindings;
    return sortedFindings.filter((f) => f.severity === filterSeverity);
  }, [sortedFindings, filterSeverity]);

  const actionableFindings = useMemo(
    () => filteredFindings.filter((f) => f.severity !== "pass"),
    [filteredFindings],
  );
  const passedFindings = useMemo(
    () => filteredFindings.filter((f) => f.severity === "pass"),
    [filteredFindings],
  );

  if (!isOpen) return null;

  const handleRescreen = () => {
    setIsRescreening(true);
    setTimeout(() => {
      const newReport = screenExportDocument(
        shipment,
        activeAuditOption.docType,
        customDocText.trim() || readCurrentPaperText(),
        isId,
      );
      setReport(newReport);
      setExpandedId(null);
      setIsRescreening(false);
      toast.success("Pemindaian selesai", {
        description: `Skor kepatuhan ${activeAuditOption.label}: ${newReport.score}/100.`,
      });
    }, 350);
  };

  const processUploadedFile = async (file: File) => {
    setUploadedFileName(file.name);
    if (file.type.startsWith("text/") || /\.(txt|csv|md|json|html)$/i.test(file.name)) {
      const text = await file.text();
      setCustomDocText(text);
      setAuditReady(true);
      toast.success(`File "${file.name}" dimuat & diaudit`);
    } else {
      setCustomDocText(`Dokumen: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
      setAuditReady(true);
      setShowPasteBox(true);
      toast.info(`File "${file.name}" diterima`, {
        description: "Audit awal dijalankan. Tempel teks dokumen jika ingin pemeriksaan detail isi naskah.",
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
    e.target.value = "";
  };

  const handleExecuteFix = (action: ScreeningFixAction) => {
    if (action.type === "open_master_data") {
      if (onOpenMasterData) {
        onOpenMasterData();
      } else {
        onClose();
        toast.info("Buka tombol 'Data Master' di atas dokumen untuk melengkapi data transaksi.");
      }
      return;
    }

    if (action.type === "enable_edit_mode") {
      if (onEnableEditMode) {
        onEnableEditMode();
      } else {
        onClose();
        toast.info("Aktifkan 'Mode Edit' di ribbon atas untuk menyunting naskah dokumen.");
      }
      return;
    }

    if (action.type === "update_field") {
      const entries = Object.entries(action.updates) as [keyof Shipment, Shipment[keyof Shipment]][];
      for (const [key, value] of entries) {
        update(key, value);
      }
      const nextShipment: Shipment = { ...shipment, ...action.updates };
      const nextReport = screenExportDocument(
        nextShipment,
        selectedDocument,
        readCurrentPaperText(),
        isId,
      );
      setReport(nextReport);
      setExpandedId(null);
      toast.success("Perbaikan diterapkan", {
        description: action.successMessage,
      });
      return;
    }

    if (action.type === "replace_typo") {
      const count = replaceTypoInPaperDom(action.pattern, action.replacement);
      if (count > 0) {
        update("docEditorContentVersion", (shipment.docEditorContentVersion || 0) + 1);
        const nextReport = screenExportDocument(
          shipment,
          selectedDocument,
          readCurrentPaperText(),
          isId,
        );
        setReport(nextReport);
        setExpandedId(null);
        toast.success("Ejaan diperbaiki", {
          description: action.successMessage,
        });
      } else if (onEnableEditMode) {
        onEnableEditMode();
      }
    }
  };

  const handleSecondaryAction = (type: "open_master_data" | "enable_edit_mode") => {
    if (type === "open_master_data" && onOpenMasterData) {
      onOpenMasterData();
    } else if (type === "enable_edit_mode" && onEnableEditMode) {
      onEnableEditMode();
    }
  };

  // Ring progress SVG (radius 20, circumference ~125.66)
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.max(0, Math.min(100, report.score)) / 100) * circumference;

  const statusMeta =
    report.status === "verified"
      ? { label: "Lolos verifikasi", ringColor: "#16a34a" }
      : report.status === "warning"
        ? { label: "Peringatan minor · Bisa diterbitkan", ringColor: "#d97706" }
        : { label: "Perlu koreksi sebelum terbit", ringColor: "#dc2626" };

  const renderSeverityIcon = (severity: ScreeningSeverity) => {
    switch (severity) {
      case "error":
        return <AlertCircle size={16} className="doc-audit-icon is-error" />;
      case "warning":
        return <AlertTriangle size={16} className="doc-audit-icon is-warning" />;
      case "pass":
        return <CheckCircle2 size={16} className="doc-audit-icon is-pass" />;
      default:
        return <Info size={16} className="doc-audit-icon is-info" />;
    }
  };

  const renderFindingRow = (finding: ScreeningFinding) => {
    const isActionable = finding.severity !== "pass";
    const isExpanded = expandedId === finding.id;
    const previewLine = isActionable ? finding.location : finding.description;
    const isAutoFix =
      finding.fixAction?.type === "update_field" || finding.fixAction?.type === "replace_typo";
    const canShowSecondary =
      (finding.secondaryAction?.type === "open_master_data" && Boolean(onOpenMasterData)) ||
      (finding.secondaryAction?.type === "enable_edit_mode" && Boolean(onEnableEditMode));

    return (
      <div
        key={finding.id}
        className={`finding-card severity-${finding.severity} ${isExpanded ? "is-expanded" : ""}`}
      >
        <button
          type="button"
          className="finding-row-trigger"
          aria-expanded={isExpanded}
          onClick={() => setExpandedId(isExpanded ? null : finding.id)}
        >
          <span className="finding-icon-col">{renderSeverityIcon(finding.severity)}</span>

          <span className="finding-main-copy">
            <span className="finding-title">{finding.title}</span>
            <span className="finding-subtitle">{previewLine}</span>
          </span>

          <span className="finding-right-meta">
            <span className={`finding-severity-tag severity-${finding.severity}`}>
              {finding.severity === "error" && "Kritis"}
              {finding.severity === "warning" && "Peringatan"}
              {finding.severity === "pass" && "Valid"}
              {finding.severity === "info" && "Info"}
            </span>
            <ChevronDown
              size={15}
              className={`finding-chevron ${isExpanded ? "is-open" : ""}`}
            />
          </span>
        </button>

        {isExpanded && (
          <div className="finding-detail-panel">
            {!isActionable && (
              <p className="finding-detail-meta">{finding.location}</p>
            )}
            <p className="finding-desc">
              {isActionable ? finding.description : finding.recommendation}
            </p>
            {isActionable && finding.recommendation && (
              <div className="finding-recommendation-box">
                <p className="rec-line">
                  <span className="rec-label">Saran:</span>
                  <span className="rec-text">{finding.recommendation}</span>
                </p>
                {(finding.fixAction || canShowSecondary) && (
                  <div className="finding-action-row">
                    {finding.fixAction && (
                      <button
                        type="button"
                        className={`finding-fix-btn ${isAutoFix ? "is-autofix" : ""}`}
                        onClick={() => handleExecuteFix(finding.fixAction!)}
                      >
                        {isAutoFix ? <Wrench size={12.5} /> : null}
                        <span>{finding.fixAction.label}</span>
                        {!isAutoFix ? <ArrowRight size={13} /> : null}
                      </button>
                    )}
                    {canShowSecondary && finding.secondaryAction && (
                      <button
                        type="button"
                        className="finding-fix-secondary-btn"
                        onClick={() => handleSecondaryAction(finding.secondaryAction!.type)}
                      >
                        <span>{finding.secondaryAction.label}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const showGroupedSections =
    filterSeverity === "all" && actionableFindings.length > 0 && passedFindings.length > 0;

  return (
    <div
      className="doc-screening-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-audit-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="doc-screening-modal-container">
        {/* 1. Aligned Typographic Header */}
        <div className="doc-screening-modal-header">
          <div className="doc-audit-header-copy">
            <div className="doc-audit-title-row">
              <h3 id="doc-audit-modal-title" className="screening-modal-title">
                Audit Dokumen
              </h3>
              <span className="doc-audit-doc-chip">{activeAuditOption.label}</span>
            </div>
            <span className="screening-timestamp">
              {!auditReady
                ? "Unggah dokumen ekspor perusahaan Anda untuk memulai audit"
                : `Dipindai ${report.screenedAt} · ${
                    uploadedFileName
                      ? `File: ${uploadedFileName}`
                      : customDocText.trim()
                        ? "Teks dokumen sendiri"
                        : report.isEditedManual
                          ? "Naskah hasil edit"
                          : "Data transaksi aktif"
                  }`}
            </span>
          </div>

          <div className="header-actions">
            {auditReady && (
              <button
                type="button"
                className="btn-rescreen"
                onClick={handleRescreen}
                disabled={isRescreening}
                title="Pindai ulang dokumen sekarang"
              >
                <RefreshCw size={13} className={isRescreening ? "animate-spin" : ""} />
                <span>Pindai Ulang</span>
              </button>
            )}
            <button
              type="button"
              className="btn-close-screening"
              onClick={onClose}
              title="Tutup dialog audit"
              aria-label="Tutup dialog audit"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.csv,.md,.json,.html,.pdf,.docx,.doc,.xlsx,.xls,.png,.jpg,.jpeg"
          onChange={handleFileUpload}
          style={{ display: "none" }}
        />

        {/* JIKA BELUM UNGGAH DOKUMEN (MODE AWAL PERUSAHAAN SUDAH EKSPOR) */}
        {!auditReady ? (
          <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="audit-doc-select-init" style={{ fontSize: 12.5, fontWeight: 600, color: "#334155" }}>
                Pilih Jenis Dokumen yang Ingin Diaudit
              </label>
              <select
                id="audit-doc-select-init"
                value={auditDocId}
                onChange={(e) => setAuditDocId(e.target.value)}
                style={{
                  width: "100%",
                  height: 38,
                  padding: "0 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  fontSize: 13,
                  fontWeight: 500,
                  color: "#0f172a",
                }}
              >
                <optgroup label="Dokumen Eksportir">
                  {AUDIT_DOC_OPTIONS.filter((o) => o.group === "exporter").map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Dokumen Pihak Ketiga / Instansi (B/L, PEB, COO, dll.)">
                  {AUDIT_DOC_OPTIONS.filter((o) => o.group === "third_party").map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void processUploadedFile(dropped);
              }}
              style={{
                border: "2px dashed #cbd5e1",
                borderRadius: 12,
                background: "#f8fafc",
                padding: "32px 20px",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  color: "#1d4ed8",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <FileUp size={22} />
              </div>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                Seret &amp; lepas file {activeAuditOption.label} di sini
              </div>
              <div style={{ fontSize: 12.5, color: "#64748b", maxWidth: 420, lineHeight: 1.5 }}>
                Mendukung format perusahaan Anda sendiri (PDF, Word, Excel, Gambar, atau Teks) termasuk B/L, PEB, dan e-SKA/COO.
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 6, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    height: 36,
                    padding: "0 16px",
                    borderRadius: 8,
                    border: "none",
                    background: "#1d4ed8",
                    color: "#ffffff",
                    fontSize: 13,
                    fontWeight: 600,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    cursor: "pointer",
                  }}
                >
                  <FileUp size={15} />
                  <span>Pilih File Dokumen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasteBox((v) => !v)}
                  style={{
                    height: 36,
                    padding: "0 14px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {showPasteBox ? "Tutup Kolom Teks" : "Tempel Teks Manual"}
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <textarea
                  rows={4}
                  value={customDocText}
                  onChange={(e) => setCustomDocText(e.target.value)}
                  placeholder={`Tempel isi teks ${activeAuditOption.label} di sini...`}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    fontSize: 12.5,
                    color: "#0f172a",
                    resize: "vertical",
                  }}
                />
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    disabled={!customDocText.trim()}
                    onClick={() => setAuditReady(true)}
                    style={{
                      height: 34,
                      padding: "0 14px",
                      borderRadius: 8,
                      border: "none",
                      background: customDocText.trim() ? "#1d4ed8" : "#cbd5e1",
                      color: "#ffffff",
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: customDocText.trim() ? "pointer" : "not-allowed",
                    }}
                  >
                    Mulai Audit Teks →
                  </button>
                </div>
              </div>
            )}

            <div style={{ textAlign: "center" }}>
              <button
                type="button"
                onClick={() => setAuditReady(true)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#2563eb",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Atau audit data transaksi aktif tanpa unggah file →
              </button>
            </div>
          </div>
        ) : (
          <>
        {/* 1B. Pemilih Semua Dokumen Ekspor + Unggah Format Sendiri */}
        <div
          style={{
            padding: "12px 24px",
            borderBottom: "1px solid #e2e8f0",
            background: "#f8fafc",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 220 }}>
              <label htmlFor="audit-doc-select" style={{ fontSize: 12, fontWeight: 600, color: "#475569", whiteSpace: "nowrap" }}>
                Jenis Dokumen:
              </label>
              <select
                id="audit-doc-select"
                value={auditDocId}
                onChange={(e) => setAuditDocId(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 34,
                  padding: "0 10px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: "#0f172a",
                }}
              >
                <optgroup label="Dokumen Eksportir">
                  {AUDIT_DOC_OPTIONS.filter((o) => o.group === "exporter").map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Dokumen Pihak Ketiga / Instansi (B/L, PEB, COO, dll.)">
                  {AUDIT_DOC_OPTIONS.filter((o) => o.group === "third_party").map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={{
                  height: 34,
                  padding: "0 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#0f172a",
                  fontSize: 12,
                  fontWeight: 600,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <FileUp size={14} />
                <span>{uploadedFileName ? "Ganti File" : "Unggah Dokumen"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                style={{
                  height: 34,
                  padding: "0 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: showPasteBox ? "#eff6ff" : "#ffffff",
                  color: showPasteBox ? "#1d4ed8" : "#475569",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {showPasteBox ? "Tutup Teks" : "Tempel Teks"}
              </button>
            </div>
          </div>

          {showPasteBox && (
            <textarea
              rows={3}
              value={customDocText}
              onChange={(e) => setCustomDocText(e.target.value)}
              placeholder={`Tempel isi teks ${activeAuditOption.label} format perusahaan Anda di sini untuk diaudit otomatis...`}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                fontSize: 12,
                color: "#0f172a",
                resize: "vertical",
              }}
            />
          )}
        </div>

        {/* 2. Executive Inset Scorecard (Aligned to 24px Axis) */}
        <div className="doc-audit-scorecard-wrap">
          <div className={`screening-score-banner status-${report.status}`}>
            <div className="score-info-box">
              <div className="score-status-badge">
                <span className="doc-audit-status-dot" />
                <span>{statusMeta.label}</span>
              </div>
              <p className="score-summary-text">{report.summary}</p>
            </div>

            <div className="doc-audit-score-right" aria-label={`Skor kepatuhan ${report.score} dari 100`}>
              <div className="doc-audit-gauge">
                <svg width="44" height="44" viewBox="0 0 48 48" className="doc-audit-gauge-svg">
                  <circle cx="24" cy="24" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="4" />
                  <circle
                    cx="24"
                    cy="24"
                    r={radius}
                    fill="none"
                    stroke={statusMeta.ringColor}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    transform="rotate(-90 24 24)"
                  />
                </svg>
                <span className="doc-audit-gauge-val">{report.score}</span>
              </div>
              <div className="doc-audit-score-caption">
                <span className="doc-audit-score-denom">/100</span>
                <span className="doc-audit-score-label">Skor</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Aligned Underline Filter Tabs */}
        <div className="screening-filter-strip" role="tablist" aria-label="Filter hasil audit">
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "all"}
            className={`filter-btn ${filterSeverity === "all" ? "active" : ""}`}
            onClick={() => setFilterSeverity("all")}
          >
            <span>Semua</span>
            <span className="filter-count">{report.findings.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "error"}
            className={`filter-btn error ${filterSeverity === "error" ? "active" : ""}`}
            onClick={() => setFilterSeverity("error")}
          >
            <span>Kritis</span>
            <span className="filter-count">{report.errorCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "warning"}
            className={`filter-btn warning ${filterSeverity === "warning" ? "active" : ""}`}
            onClick={() => setFilterSeverity("warning")}
          >
            <span>Peringatan</span>
            <span className="filter-count">{report.warningCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "pass"}
            className={`filter-btn pass ${filterSeverity === "pass" ? "active" : ""}`}
            onClick={() => setFilterSeverity("pass")}
          >
            <span>Valid</span>
            <span className="filter-count">{report.passedCount}</span>
          </button>
        </div>

        {/* 4. Grouped Inset Checklist on Soft Canvas */}
        <div className="screening-findings-list">
          {filteredFindings.length === 0 ? (
            <div className="screening-empty-state">
              <CheckCircle2 size={24} className="doc-audit-icon is-pass" />
              <p className="doc-audit-empty-title">Tidak ada temuan pada kategori ini</p>
              <p className="doc-audit-empty-sub">Seluruh bagian yang diperiksa telah memenuhi standar ekspor.</p>
            </div>
          ) : showGroupedSections ? (
            <div className="doc-audit-sections">
              <section className="doc-audit-section">
                <div className="doc-audit-section-head">
                  <span>Perlu Ditinjau</span>
                  <span className="doc-audit-section-count">{actionableFindings.length}</span>
                </div>
                <div className="doc-audit-checklist">
                  {actionableFindings.map(renderFindingRow)}
                </div>
              </section>

              <section className="doc-audit-section">
                <div className="doc-audit-section-head">
                  <span>Terverifikasi</span>
                  <span className="doc-audit-section-count">{passedFindings.length}</span>
                </div>
                <div className="doc-audit-checklist">
                  {passedFindings.map(renderFindingRow)}
                </div>
              </section>
            </div>
          ) : (
            <div className="doc-audit-checklist">
              {filteredFindings.map(renderFindingRow)}
            </div>
          )}
        </div>
          </>
        )}

        {/* 5. Aligned Single-Row Footer */}
        <div className="doc-screening-modal-footer">
          <span className="screening-footer-note">
            Standar ICC UCP 600 · Incoterms 2020 · Validasi perbankan
          </span>
          <button
            type="button"
            className="btn-done-screening"
            onClick={onClose}
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
