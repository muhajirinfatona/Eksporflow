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
  ArrowRight,
  BellRing,
  CheckCircle2,
  FileCheck2,
  FolderArchive,
  Globe,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { useMemo } from "react";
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
  borderRadius: 10,
  border: "1px solid #d4dfee",
  background: "#ffffff",
  fontSize: 13,
  color: "#0f172a",
  outline: "none",
  boxSizing: "border-box",
};

const COMPACT_INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  height: 35,
  padding: "0 10px",
  borderRadius: 8,
  border: "1px solid #d4dfee",
  background: "#ffffff",
  fontSize: 12.5,
  color: "#0f172a",
  outline: "none",
  boxSizing: "border-box",
};

export function ComplianceLartasModule({
  shipment,
  update,
  navigate,
}: ComplianceLartasModuleProps) {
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
        ? { bg: "#ecfdf5", border: "#a7f3d0", color: "#047857", text: `${validPermitCount}/4 Aktif` }
        : { bg: "#f1f5f9", border: "#dce6f2", color: "#475569", text: "0/4 Terisi" };

  return (
    <div className="module-stack" style={{ gap: 16, paddingBottom: 56 }}>
      {/* 1. 3 Kartu KPI Simetris (Struktur & Tinggi Seragam) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 14,
        }}
      >
        {/* KPI 1: Status HS & Lartas */}
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #dce6f2",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: `inset 0 3px 0 0 ${hsVerification.lartasRequired ? "#f59e0b" : "#10b981"}, 0 2px 8px -2px rgba(15,41,66,0.06)`,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            cursor: "default",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500 }}>
              Status HS &amp; Lartas
            </span>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                background: hsVerification.lartasRequired ? "#fffbeb" : "#ecfdf5",
                border: hsVerification.lartasRequired ? "1px solid #fde68a" : "1px solid #a7f3d0",
                color: hsVerification.lartasRequired ? "#d97706" : "#059669",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Scale size={14} />
            </span>
          </div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: "#0f172a",
              letterSpacing: "-0.02em",
              lineHeight: 1.25,
            }}
          >
            {lartasShortLabel}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
            <span
              style={{
                background: "#f1f5f9",
                color: "#334155",
                border: "1px solid #dce6f2",
                padding: "1.5px 6px",
                borderRadius: 5,
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              HS {shipment.hsCode || "-"}
            </span>
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {hsVerification.alignmentStatus}
            </span>
          </div>
        </div>

        {/* KPI 2: Negara Tujuan & Preferensi */}
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #dce6f2",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "inset 0 3px 0 0 #0d9488, 0 2px 8px -2px rgba(15,41,66,0.06)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            cursor: "default",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500 }}>
              Pasar Tujuan Ekspor
            </span>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                background: "#f0fdfa",
                border: "1px solid #99f6e4",
                color: "#0f766e",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Globe size={14} />
            </span>
          </div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: "#0f172a",
              letterSpacing: "-0.02em",
              lineHeight: 1.25,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {shipment.buyerCountry || "Belum diatur"}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
            <span
              style={{
                background: "#f0fdfa",
                color: "#0f766e",
                border: "1px solid #99f6e4",
                padding: "1.5px 6px",
                borderRadius: 5,
                fontWeight: 600,
              }}
            >
              e-SKA / FTA
            </span>
            <span>{hsVerification.requiredPermits.length} dokumen wajib</span>
          </div>
        </div>

        {/* KPI 3: Masa Berlaku Izin */}
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #dce6f2",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: `inset 0 3px 0 0 ${criticalAlerts.length > 0 ? "#f59e0b" : "#10b981"}, 0 2px 8px -2px rgba(15,41,66,0.06)`,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            cursor: "default",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500 }}>
              Peringatan Izin (≤ 30 Hari)
            </span>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                background: criticalAlerts.length > 0 ? "#fffbeb" : "#ecfdf5",
                border: criticalAlerts.length > 0 ? "1px solid #fde68a" : "1px solid #a7f3d0",
                color: criticalAlerts.length > 0 ? "#d97706" : "#059669",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={14} />
            </span>
          </div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: "#0f172a",
              letterSpacing: "-0.02em",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.25,
            }}
          >
            {criticalAlerts.length} Item
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
            <span
              style={{
                background: permitSummaryBadge.bg,
                color: permitSummaryBadge.color,
                border: `1px solid ${permitSummaryBadge.border}`,
                padding: "1.5px 6px",
                borderRadius: 5,
                fontWeight: 600,
              }}
            >
              {permitSummaryBadge.text}
            </span>
            <span>{criticalAlerts.length > 0 ? "Perlu perpanjangan" : "Tidak ada kedaluwarsa"}</span>
          </div>
        </div>
      </div>

      {/* Peringatan Dini Izin (Hanya muncul bila ada izin mendekati habis) */}
      {criticalAlerts.length > 0 && (
        <div
          style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: 12,
            padding: "10px 14px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#92400e" }}>
            <BellRing size={15} style={{ color: "#d97706", flexShrink: 0 }} />
            <span>
              <b>Perlu Perhatian:</b>{" "}
              {criticalAlerts.map((a) => `${a.label} (${a.statusLabel})`).join(" · ")}
            </span>
          </div>
          <StatusPill tone="amber">{criticalAlerts.length} Izin</StatusPill>
        </div>
      )}

      {/* 2. Grid Utama 2 Kolom Bersih (Tanpa Kotak Berlapis Ganda) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 1fr)",
          gap: 16,
          alignItems: "stretch",
        }}
      >
        {/* Panel Kiri: Verifikasi HS Code & Tarif FTA */}
        <section
          className="panel"
          style={{
            padding: "18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
              Verifikasi HS Code &amp; Tarif FTA
            </h3>
            <StatusPill tone={hsVerification.alignmentTone}>
              {hsVerification.alignmentStatus}
            </StatusPill>
          </div>

          {/* Form 2x2 Sejajar Sempurna */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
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
            <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 500, color: "#475569" }}>
              <span>HS Code (BTKI)</span>
              <input
                type="text"
                style={{ ...INPUT_STYLE, fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }}
                value={shipment.hsCode}
                onChange={(e) => update("hsCode", e.target.value)}
                placeholder="Contoh: 1702.90.91"
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 500, color: "#475569" }}>
              <span>Negara Tujuan</span>
              <input
                type="text"
                style={INPUT_STYLE}
                value={shipment.buyerCountry}
                onChange={(e) => update("buyerCountry", e.target.value)}
                placeholder="Contoh: Belanda / Jepang"
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 500, color: "#475569" }}>
              <span>Preset Komoditas</span>
              <select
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
          </div>

          {/* Ringkasan Hasil Klasifikasi (Flat, Pemisah Hairline, Tanpa Nested Box Berlebih) */}
          <div
            style={{
              borderTop: "1px solid #e2ebf5",
              paddingTop: 14,
              display: "flex",
              flexDirection: "column",
              gap: 11,
              flex: 1,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#0f172a" }}>
                Klasifikasi &amp; Status Lartas
              </span>
              <StatusPill tone={hsVerification.lartasRequired ? "amber" : "green"}>
                {hsVerification.lartasStatus}
              </StatusPill>
            </div>

            <p style={{ margin: 0, fontSize: 12.5, color: "#475569", lineHeight: 1.5 }}>
              {hsVerification.summaryNote}
            </p>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                padding: "9px 12px",
                borderRadius: 8,
                background: "#f8fafc",
                borderLeft: "3px solid #0d9488",
              }}
            >
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "#0f766e" }}>
                Catatan Tarif &amp; Preferensi FTA
              </span>
              <span style={{ fontSize: 12, color: "#334155", lineHeight: 1.45 }}>
                {hsVerification.destinationDutyHint}
              </span>
            </div>

            {hsVerification.alternativeHsCode && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "9px 12px",
                  borderRadius: 8,
                  background: "#f8fafc",
                  borderLeft: "3px solid #10b981",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#047857", display: "flex", alignItems: "center", gap: 5 }}>
                    <FileCheck2 size={13} /> Alternatif Legal: {hsVerification.alternativeHsCode}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#475569", marginTop: 2 }}>
                    {hsVerification.alternativeReason}
                  </div>
                </div>
                {shipment.hsCode !== hsVerification.alternativeHsCode && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: "5px 10px", fontSize: 11.5, flexShrink: 0 }}
                    onClick={() => applyRecommendedHs(hsVerification.alternativeHsCode!)}
                  >
                    Pakai {hsVerification.alternativeHsCode}
                  </button>
                )}
              </div>
            )}

            {/* Dokumen Wajib */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 7 }}>
                Dokumen Kepatuhan Wajib
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {hsVerification.requiredPermits.map((doc) => (
                  <span
                    key={doc}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: 12,
                      color: "#334155",
                      background: "#f8fafc",
                      border: "1px solid #dce6f2",
                      borderRadius: 6,
                      padding: "4px 9px",
                      cursor: "default",
                    }}
                  >
                    <CheckCircle2 size={12} style={{ color: "#10b981", flexShrink: 0 }} />
                    {doc}
                  </span>
                ))}
              </div>
            </div>

            {/* Footer Aksi Cepat */}
            <div
              style={{
                marginTop: "auto",
                borderTop: "1px solid #e2ebf5",
                paddingTop: 12,
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="btn-primary"
                style={{ padding: "7px 14px", fontSize: 12.5 }}
                onClick={() => navigate("risk")}
              >
                <span>Buka Risk Center H-7</span>
                <ArrowRight size={13} />
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "7px 14px", fontSize: 12.5 }}
                onClick={() => navigate("audit_vault")}
              >
                <FolderArchive size={13} />
                <span>Audit Vault DJBC</span>
              </button>
            </div>
          </div>
        </section>

        {/* Panel Kanan: Masa Berlaku Izin Ekspor (Daftar Flat Pemisah Hairline, Tanpa Kotak Abu-Abu Berulang) */}
        <section className="panel" style={{ padding: "18px 20px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              paddingBottom: 12,
              borderBottom: "1px solid #e2ebf5",
            }}
          >
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
              Masa Berlaku Izin Ekspor
            </h3>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: "#475569",
                background: "#f1f5f9",
                border: "1px solid #dce6f2",
                padding: "2px 8px",
                borderRadius: 6,
                cursor: "default",
              }}
            >
              Alert ≤ 30 hari
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            {(
              [
                {
                  numKey: "quarantineNumber",
                  expKey: "quarantineExpiry",
                  label: "1. Karantina / Phytosanitary",
                  placeholder: "KT-12/2026/MKS-991",
                },
                {
                  numKey: "cooNumber",
                  expKey: "cooExpiry",
                  label: "2. e-SKA / Certificate of Origin",
                  placeholder: "e-SKA-ID-00412",
                },
                {
                  numKey: "lartasLicenseNumber",
                  expKey: "lartasExpiry",
                  label: "3. Izin Lartas / PE / V-Legal",
                  placeholder: "SVLK-045/VL/2026",
                },
                {
                  numKey: "halalOrBpomNumber",
                  expKey: "halalOrBpomExpiry",
                  label: "4. Halal / BPOM / COA Lab",
                  placeholder: "BPJPH-ID31110023",
                },
              ] as const
            ).map((item, idx, arr) => {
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
                <div
                  key={item.numKey}
                  style={{
                    padding: idx === 0 ? "10px 0 11px" : idx === arr.length - 1 ? "11px 0 2px" : "11px 0",
                    borderBottom: idx < arr.length - 1 ? "1px solid #eef2f7" : "none",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 600, color: "#0f172a" }}>
                      {item.label}
                    </span>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        fontSize: 11,
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: 5,
                        background: badgeStyle.bg,
                        border: `1px solid ${badgeStyle.border}`,
                        color: badgeStyle.color,
                        whiteSpace: "nowrap",
                        cursor: "default",
                      }}
                    >
                      {(statusItem.severity === "expired" || statusItem.severity === "expiring_soon") && (
                        <AlertTriangle size={11} />
                      )}
                      {statusItem.severity === "valid" && <CheckCircle2 size={11} />}
                      {statusItem.statusLabel}
                    </span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1fr", gap: 8 }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, color: "#64748b" }}>
                      <span>No. Sertifikat</span>
                      <input
                        type="text"
                        style={COMPACT_INPUT_STYLE}
                        placeholder={item.placeholder}
                        value={permits[item.numKey] || ""}
                        onChange={(e) => updatePermitField(item.numKey, e.target.value)}
                      />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, color: "#64748b" }}>
                      <span>Berlaku Sampai</span>
                      <input
                        type="date"
                        style={COMPACT_INPUT_STYLE}
                        value={permits[item.expKey] || ""}
                        onChange={(e) => updatePermitField(item.expKey, e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
