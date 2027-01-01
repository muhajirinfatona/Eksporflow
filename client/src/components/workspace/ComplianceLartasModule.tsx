import { StatusPill } from "@/components/workspace/Primitives";
import {
  evaluatePermitExpiries,
  HS_REFERENCE_CATALOG,
  verifyHsCodeAndLartas,
  type ExportPermitRecord,
} from "@shared/exportCompliance";
import type { ScreenId } from "@shared/risk";
import type { Shipment } from "@shared/shipment";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Globe,
  HelpCircle,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

interface ComplianceLartasModuleProps {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
}

const INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  height: 38,
  padding: "0 12px",
  borderRadius: 9,
  border: "1px solid #d4dfee",
  background: "#ffffff",
  fontSize: 13,
  color: "#0f172a",
  outline: "none",
  boxSizing: "border-box",
};

const TABLE_INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  height: 36,
  padding: "0 10px",
  borderRadius: 8,
  border: "1px solid #d4dfee",
  background: "#ffffff",
  fontSize: 12.5,
  color: "#0f172a",
  outline: "none",
  boxSizing: "border-box",
};

const PERMIT_ROWS = [
  {
    numKey: "quarantineNumber",
    expKey: "quarantineExpiry",
    label: "Karantina / Phytosanitary",
    placeholder: "KT-12/2026/MKS-991",
  },
  {
    numKey: "cooNumber",
    expKey: "cooExpiry",
    label: "e-SKA / Certificate of Origin",
    placeholder: "e-SKA-ID-00412",
  },
  {
    numKey: "lartasLicenseNumber",
    expKey: "lartasExpiry",
    label: "Izin Lartas / PE / V-Legal",
    placeholder: "SVLK-045/VL/2026",
  },
  {
    numKey: "halalOrBpomNumber",
    expKey: "halalOrBpomExpiry",
    label: "Halal / BPOM / COA Lab",
    placeholder: "BPJPH-ID31110023",
  },
] as const;

function InfoHint({
  title,
  body,
  align = "left",
  color = "#64748b",
}: {
  title: string;
  body: string;
  align?: "left" | "right";
  color?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <span
      style={{ position: "relative", display: "inline-flex", alignItems: "center" }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`Penjelasan ${title}`}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 0,
          border: "none",
          background: "transparent",
          color,
          cursor: "pointer",
          opacity: open ? 1 : 0.72,
        }}
      >
        <HelpCircle size={13} />
      </button>
      {open && (
        <div
          role="tooltip"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            ...(align === "right" ? { right: 0 } : { left: 0 }),
            width: 264,
            padding: "10px 12px",
            borderRadius: 10,
            background: "#ffffff",
            border: "1px solid #cbd5e1",
            boxShadow: "0 10px 24px -6px rgba(15, 23, 42, 0.16)",
            zIndex: 40,
            textAlign: "left",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: "#0f172a", marginBottom: 4 }}>
            {title}
          </div>
          <div style={{ fontSize: 11.5, color: "#475569", lineHeight: 1.48, fontWeight: 400 }}>
            {body}
          </div>
        </div>
      )}
    </span>
  );
}

export function ComplianceLartasModule({
  shipment,
  update,
}: ComplianceLartasModuleProps) {
  const [activeTab, setActiveTab] = useState<"verification" | "permits">("verification");
  const permits: ExportPermitRecord = shipment.exportPermits || {};

  const hsVerification = useMemo(
    () => verifyHsCodeAndLartas(shipment.product, shipment.hsCode, shipment.buyerCountry),
    [shipment.product, shipment.hsCode, shipment.buyerCountry],
  );

  const permitStatuses = useMemo(() => evaluatePermitExpiries(permits), [permits]);

  const criticalAlerts = permitStatuses.filter(
    (p) => p.severity === "expired" || p.severity === "expiring_soon",
  );

  const validPermitCount = permitStatuses.filter((p) => p.severity === "valid").length;

  const updatePermitField = (key: keyof ExportPermitRecord, value: string) => {
    update("exportPermits", {
      ...permits,
      [key]: value,
    });
  };

  const applyRecommendedHs = (code: string) => {
    update("hsCode", code);
    toast.success(`HS Code diperbarui ke ${code}`, {
      description: "Otomatis tersinkron ke dokumen & kalkulasi harga.",
    });
  };

  const lartasShortLabel =
    hsVerification.lartasStatus === "Bebas Ekspor (Non-Lartas)"
      ? "Non-Lartas"
      : hsVerification.lartasRequired
        ? "Perlu Lartas"
        : "Cek Manual";

  const permitSummaryBadge =
    criticalAlerts.length > 0
      ? { bg: "#fffbeb", border: "#fde68a", color: "#b45309", text: `${criticalAlerts.length} Segera Habis` }
      : validPermitCount > 0
        ? { bg: "#f0fdfa", border: "#99f6e4", color: "#0f766e", text: `${validPermitCount}/4 Aktif` }
        : { bg: "#fffbeb", border: "#fde68a", color: "#b45309", text: "0/4 Terisi" };

  const permitCardTheme =
    criticalAlerts.length > 0 || validPermitCount === 0
      ? {
          accent: "#f59e0b",
          tint: "linear-gradient(180deg, rgba(245, 158, 11, 0.055) 0%, #ffffff 50%)",
          iconBg: "#fffbeb",
          iconBorder: "#fde68a",
          iconColor: "#d97706",
          helper: criticalAlerts.length > 0 ? "Perlu perpanjangan" : "Belum dilengkapi",
        }
      : {
          accent: "#0d9488",
          tint: "linear-gradient(180deg, rgba(13, 148, 136, 0.055) 0%, #ffffff 50%)",
          iconBg: "#f0fdfa",
          iconBorder: "#99f6e4",
          iconColor: "#0f766e",
          helper: "Semua izin aktif",
        };

  return (
    <div className="module-stack" style={{ gap: 16, paddingBottom: 56 }}>
      {/* 1. 3 Kartu KPI Simetris dengan Palet Semantik Lembut & Bervariasi */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 14,
        }}
      >
        {/* KPI 1: Status HS & Lartas */}
        <div className="space-stat-card-simple">
          <span className="space-stat-simple-label">Status HS &amp; Lartas</span>
          <div className="space-stat-simple-value">{lartasShortLabel}</div>
          <span className={`space-stat-simple-meta ${hsVerification.lartasRequired ? "neutral" : "positive"}`}>
            HS {shipment.hsCode || "-"} · {hsVerification.alignmentStatus}
          </span>
        </div>

        {/* KPI 2: Pasar Tujuan Ekspor */}
        <div className="space-stat-card-simple">
          <span className="space-stat-simple-label">Pasar Tujuan Ekspor</span>
          <div
            className="space-stat-simple-value"
            style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
          >
            {shipment.buyerCountry || "Belum diatur"}
          </div>
          <span className="space-stat-simple-meta neutral">
            e-SKA / FTA · {hsVerification.requiredPermits.length} dokumen wajib
          </span>
        </div>

        {/* KPI 3: Peringatan Izin */}
        <div className="space-stat-card-simple">
          <span className="space-stat-simple-label">Peringatan Izin (≤ 30 Hari)</span>
          <div className="space-stat-simple-value">{criticalAlerts.length} Item</div>
          <span className="space-stat-simple-meta neutral">
            {permitSummaryBadge.text} · {permitCardTheme.helper}
          </span>
        </div>
      </div>

      {/* 2. Baris Tab Sub-Navigasi (Identik dengan Persetujuan) */}
      <div className="space-tabs-pills">
        <button
          type="button"
          className={`space-tab-pill ${activeTab === "verification" ? "active" : ""}`}
          onClick={() => setActiveTab("verification")}
        >
          <Scale size={14} />
          <span>Verifikasi HS Code &amp; Tarif</span>
        </button>
        <button
          type="button"
          className={`space-tab-pill ${activeTab === "permits" ? "active" : ""}`}
          onClick={() => setActiveTab("permits")}
        >
          <ShieldCheck size={14} />
          <span>Masa Berlaku Izin</span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "1px 6px",
              borderRadius: 99,
              background:
                activeTab === "permits"
                  ? "rgba(255,255,255,0.22)"
                  : criticalAlerts.length > 0
                    ? "#fef3c7"
                    : "#dce6f2",
              color:
                activeTab === "permits"
                  ? "#ffffff"
                  : criticalAlerts.length > 0
                    ? "#b45309"
                    : "#475569",
            }}
          >
            {criticalAlerts.length > 0 ? `${criticalAlerts.length} Perhatian` : "4"}
          </span>
        </button>
      </div>

      {/* 3. TAB 1: VERIFIKASI HS CODE & TARIF (Layout Master-Detail Seimbang: Input Kiri | Hasil & Dokumen Kanan) */}
      {activeTab === "verification" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(310px, 0.92fr) minmax(0, 1.48fr)",
            gap: 14,
            alignItems: "stretch",
          }}
        >
          {/* Kolom Kiri: Panel Input Parameter & Alternatif HS */}
          <section
            className="panel"
            style={{
              padding: "16px 18px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                paddingBottom: 10,
                borderBottom: "1px solid #e2ebf5",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                Parameter Verifikasi
              </h3>
              <StatusPill tone={hsVerification.alignmentTone}>
                {hsVerification.alignmentStatus}
              </StatusPill>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 500, color: "#475569" }}>
                <span>Preset Komoditas</span>
                <select
                  aria-label="Preset Komoditas"
                  style={{ ...INPUT_STYLE, paddingRight: 30, textOverflow: "ellipsis" }}
                  value={hsVerification.matchedEntry?.hsCode || ""}
                  onChange={(e) => {
                    const chosen = HS_REFERENCE_CATALOG.find((c) => c.hsCode === e.target.value);
                    if (chosen) {
                      update("product", chosen.title.split("(")[0].trim());
                      update("hsCode", chosen.hsCode);
                    }
                  }}
                >
                  <option value="">Pilih komoditas referensi...</option>
                  {HS_REFERENCE_CATALOG.map((entry) => (
                    <option key={entry.hsCode} value={entry.hsCode}>
                      {entry.hsCode} · {entry.category}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 500, color: "#475569" }}>
                <span>Komoditas</span>
                <input
                  type="text"
                  style={INPUT_STYLE}
                  value={shipment.product}
                  onChange={(e) => update("product", e.target.value)}
                  placeholder="Contoh: Organic Coconut Sugar"
                />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 500, color: "#475569" }}>
                  <span>HS Code (BTKI)</span>
                  <input
                    type="text"
                    style={{ ...INPUT_STYLE, fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }}
                    value={shipment.hsCode}
                    onChange={(e) => update("hsCode", e.target.value)}
                    placeholder="1702.90.91"
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 500, color: "#475569" }}>
                  <span>Negara Tujuan</span>
                  <input
                    type="text"
                    style={INPUT_STYLE}
                    value={shipment.buyerCountry}
                    onChange={(e) => update("buyerCountry", e.target.value)}
                    placeholder="Belanda / Jepang"
                  />
                </label>
              </div>
            </div>

            {hsVerification.alternativeHsCode && (
              <div
                style={{
                  marginTop: "auto",
                  paddingTop: 12,
                  borderTop: "1px solid #e2ebf5",
                }}
              >
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #dce6f2",
                    borderRadius: 10,
                    padding: "10px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 5,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#047857",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <FileCheck2 size={13} />
                      <span>Alternatif HS:</span>
                      <span style={{ fontFamily: "var(--font-mono)", color: "#0f172a" }}>
                        {hsVerification.alternativeHsCode}
                      </span>
                    </span>
                    {shipment.hsCode !== hsVerification.alternativeHsCode && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: "4px 10px", fontSize: 11.5, flexShrink: 0 }}
                        onClick={() => applyRecommendedHs(hsVerification.alternativeHsCode!)}
                      >
                        Pakai
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#64748b", lineHeight: 1.42 }}>
                    {hsVerification.alternativeReason}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Kolom Kanan: 2 Kartu Output Rapi (Klasifikasi & Tarif di Atas + Dokumen Wajib di Bawah) */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Kartu Kanan Atas: Klasifikasi & Tarif FTA (3 Blok Horizontal Sejajar) */}
            <section className="panel" style={{ padding: "16px 18px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                  Klasifikasi &amp; Tarif FTA
                </h3>
                <StatusPill tone={hsVerification.lartasRequired ? "amber" : "green"}>
                  {hsVerification.lartasStatus}
                </StatusPill>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "0.88fr 1fr 1.22fr",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2ebf5",
                    borderRadius: 10,
                    padding: "10px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "#64748b" }}>
                      Kategori BTKI
                    </span>
                    <InfoHint
                      title="Kategori BTKI"
                      body="Pengelompokan barang resmi menurut Buku Tarif Kepabeanan Indonesia (BTKI) sebagai dasar kode HS di PEB Bea Cukai dan syarat izin ekspor."
                    />
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "#0f172a", lineHeight: 1.38 }}>
                    {hsVerification.matchedEntry?.category || "Klasifikasi Khusus / Manual"}
                  </span>
                  <span style={{ marginTop: "auto", paddingTop: 4, fontSize: 11, color: "#64748b", lineHeight: 1.35 }}>
                    Kelompok tarif resmi Bea Cukai.
                  </span>
                </div>

                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2ebf5",
                    borderRadius: 10,
                    padding: "10px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "#64748b" }}>
                      Tarif Acuan (MFN)
                    </span>
                    <InfoHint
                      title="Tarif Acuan (MFN)"
                      body="MFN (Most Favoured Nation) adalah tarif bea masuk normal yang dibayar buyer di negara tujuan bila ekspor tidak melampirkan e-SKA / skema FTA."
                    />
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 500, color: "#1e293b", lineHeight: 1.4 }}>
                    {hsVerification.matchedEntry?.baseTariffNote || hsVerification.summaryNote}
                  </span>
                  <span style={{ marginTop: "auto", paddingTop: 4, fontSize: 11, color: "#64748b", lineHeight: 1.35 }}>
                    Bea masuk normal buyer tanpa e-SKA.
                  </span>
                </div>

                <div
                  style={{
                    background: "#f0fdfa",
                    border: "1px solid #99f6e4",
                    borderRadius: 10,
                    padding: "10px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "#0f766e" }}>
                      Preferensi FTA
                    </span>
                    <InfoHint
                      title="Preferensi FTA & e-SKA"
                      body="Potongan hingga 0% bea masuk di negara mitra perjanjian dagang Indonesia (seperti IUAE-CEPA, IJ-EPA, RCEP, ATIGA). Syaratnya: lampirkan dokumen e-SKA / Certificate of Origin."
                      align="right"
                      color="#0f766e"
                    />
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 500, color: "#134e4a", lineHeight: 1.4 }}>
                    {hsVerification.matchedEntry?.ftaBenefitNote || hsVerification.destinationDutyHint}
                  </span>
                  <span style={{ marginTop: "auto", paddingTop: 4, fontSize: 11, color: "#0f766e", lineHeight: 1.35 }}>
                    Diskon bea masuk dengan lampiran e-SKA.
                  </span>
                </div>
              </div>
            </section>

            {/* Kartu Kanan Bawah: Dokumen Kepatuhan Wajib */}
            <section
              className="panel"
              style={{
                padding: "16px 18px",
                flex: 1,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingBottom: 10,
                  borderBottom: "1px solid #e2ebf5",
                }}
              >
                <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                  Dokumen Kepatuhan Wajib
                </h3>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "#475569",
                    background: "#f1f5f9",
                    border: "1px solid #dce6f2",
                    padding: "2px 8px",
                    borderRadius: 6,
                    cursor: "default",
                  }}
                >
                  {hsVerification.requiredPermits.length} Dokumen
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
                {hsVerification.requiredPermits.map((doc, idx, arr) => (
                  <div
                    key={doc}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: "10px 0",
                      borderBottom: idx < arr.length - 1 ? "1px solid #eef2f7" : "none",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                      <CheckCircle2 size={15} style={{ color: "#10b981", flexShrink: 0 }} />
                      <span style={{ fontSize: 13, color: "#1e293b", lineHeight: 1.4 }}>
                        {doc}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#047857",
                        background: "#ecfdf5",
                        border: "1px solid #a7f3d0",
                        padding: "2px 8px",
                        borderRadius: 5,
                        flexShrink: 0,
                        cursor: "default",
                      }}
                    >
                      Wajib
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* 4. TAB 2: MASA BERLAKU IZIN EKSPOR (Tabel Terpadu 4 Kolom Bersih, Identik dengan Persetujuan) */}
      {activeTab === "permits" && (
        <div className="space-card-table-container">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              padding: "13px 18px",
              background: "#ffffff",
              borderBottom: "1px solid #dce6f2",
            }}
          >
            <div>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                Masa Berlaku Izin Ekspor
              </div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                Peringatan otomatis aktif saat masa berlaku tersisa ≤ 30 hari.
              </div>
            </div>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: "4px 10px",
                borderRadius: 6,
                background: permitSummaryBadge.bg,
                border: `1px solid ${permitSummaryBadge.border}`,
                color: permitSummaryBadge.color,
                cursor: "default",
              }}
            >
              {permitSummaryBadge.text}
            </span>
          </div>

          <div style={{ width: "100%", overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
              <colgroup>
                <col style={{ width: "28%" }} />
                <col style={{ width: "31%" }} />
                <col style={{ width: "21%" }} />
                <col style={{ width: "20%" }} />
              </colgroup>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #dce6f2" }}>
                  <th style={{ padding: "10px 18px", textAlign: "left", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Jenis Izin
                  </th>
                  <th style={{ padding: "10px 12px", textAlign: "left", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Nomor Sertifikat / SK
                  </th>
                  <th style={{ padding: "10px 12px", textAlign: "left", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Berlaku Sampai
                  </th>
                  <th style={{ padding: "10px 18px", textAlign: "right", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {PERMIT_ROWS.map((item, idx) => {
                  const statusItem = permitStatuses[idx];
                  const badgeStyle =
                    statusItem.severity === "valid"
                      ? { bg: "#ecfdf5", border: "#a7f3d0", color: "#047857" }
                      : statusItem.severity === "expiring_soon"
                        ? { bg: "#fffbeb", border: "#fde68a", color: "#b45309" }
                        : statusItem.severity === "expired"
                          ? { bg: "#fef2f2", border: "#fecaca", color: "#b91c1c" }
                          : { bg: "#f1f5f9", border: "#dce6f2", color: "#475569" };

                  return (
                    <tr
                      key={item.numKey}
                      style={{
                        background: "#ffffff",
                        borderBottom: idx < PERMIT_ROWS.length - 1 ? "1px solid #eef2f7" : "none",
                      }}
                    >
                      <td style={{ padding: "12px 18px", verticalAlign: "middle" }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#0f172a" }}>
                          {idx + 1}. {item.label}
                        </div>
                      </td>
                      <td style={{ padding: "12px 12px", verticalAlign: "middle" }}>
                        <input
                          type="text"
                          style={TABLE_INPUT_STYLE}
                          placeholder={item.placeholder}
                          value={permits[item.numKey] || ""}
                          onChange={(e) => updatePermitField(item.numKey, e.target.value)}
                        />
                      </td>
                      <td style={{ padding: "12px 12px", verticalAlign: "middle" }}>
                        <input
                          type="date"
                          style={TABLE_INPUT_STYLE}
                          value={permits[item.expKey] || ""}
                          onChange={(e) => updatePermitField(item.expKey, e.target.value)}
                        />
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "right", verticalAlign: "middle" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 11.5,
                            fontWeight: 600,
                            padding: "3px 9px",
                            borderRadius: 6,
                            background: badgeStyle.bg,
                            border: `1px solid ${badgeStyle.border}`,
                            color: badgeStyle.color,
                            whiteSpace: "nowrap",
                            cursor: "default",
                          }}
                        >
                          {(statusItem.severity === "expired" || statusItem.severity === "expiring_soon") && (
                            <AlertTriangle size={12} />
                          )}
                          {statusItem.severity === "valid" && <CheckCircle2 size={12} />}
                          {statusItem.statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
