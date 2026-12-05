import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Info,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Shipment, DocumentType } from "@shared/shipment";
import {
  screenExportDocument,
  type DocumentScreeningReport,
  type ScreeningFinding,
  type ScreeningSeverity,
} from "@/lib/documentAiScreening";

interface DocumentAiScreeningModalProps {
  isOpen: boolean;
  onClose: () => void;
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  selectedDocument: DocumentType;
  isId?: boolean;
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

export function DocumentAiScreeningModal({
  isOpen,
  onClose,
  shipment,
  selectedDocument,
  isId = false,
  onOpenMasterData,
  onEnableEditMode,
}: DocumentAiScreeningModalProps) {
  const [filterSeverity, setFilterSeverity] = useState<"all" | "error" | "warning" | "pass">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [report, setReport] = useState<DocumentScreeningReport>(() =>
    screenExportDocument(shipment, selectedDocument, readCurrentPaperText(), isId),
  );
  const [isRescreening, setIsRescreening] = useState(false);

  // Segarkan hasil audit setiap kali modal dibuka atau dokumen berubah
  useEffect(() => {
    if (!isOpen) return;
    setFilterSeverity("all");
    setExpandedId(null);
    setReport(screenExportDocument(shipment, selectedDocument, readCurrentPaperText(), isId));
  }, [isOpen, shipment, selectedDocument, isId]);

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
      const newReport = screenExportDocument(shipment, selectedDocument, readCurrentPaperText(), isId);
      setReport(newReport);
      setExpandedId(null);
      setIsRescreening(false);
      toast.success("Pemindaian selesai", {
        description: `Skor kepatuhan dokumen: ${newReport.score}/100.`,
      });
    }, 350);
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

  const getFixAction = (finding: ScreeningFinding): { label: string; onClick: () => void } | null => {
    if (finding.severity === "pass") return null;
    if (finding.category === "commercial" || finding.category === "banking" || finding.category === "logistics") {
      return onOpenMasterData ? { label: "Perbaiki di Data Master", onClick: onOpenMasterData } : null;
    }
    if (finding.category === "legal" || finding.category === "spelling" || finding.category === "structure") {
      return onEnableEditMode ? { label: "Edit Naskah Dokumen", onClick: onEnableEditMode } : null;
    }
    return null;
  };

  const renderFindingRow = (finding: ScreeningFinding) => {
    const isActionable = finding.severity !== "pass";
    const isExpanded = expandedId === finding.id;
    const previewLine = isActionable ? finding.location : finding.description;
    const fixAction = getFixAction(finding);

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
            <p className="finding-desc">{finding.description}</p>
            {isActionable && finding.recommendation && (
              <div className="finding-recommendation-box">
                <p className="rec-line">
                  <span className="rec-label">Saran:</span>
                  <span className="rec-text">{finding.recommendation}</span>
                </p>
                {fixAction && (
                  <button
                    type="button"
                    className="finding-fix-btn"
                    onClick={fixAction.onClick}
                  >
                    <span>{fixAction.label}</span>
                    <ArrowRight size={13} />
                  </button>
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
              <span className="doc-audit-doc-chip">{selectedDocument}</span>
            </div>
            <span className="screening-timestamp">
              Dipindai {report.screenedAt} · {report.isEditedManual ? "Naskah hasil edit" : "Data transaksi asli"}
            </span>
          </div>

          <div className="header-actions">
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
