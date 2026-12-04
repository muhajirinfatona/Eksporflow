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

  return (
    <div className="module-stack" style={{ gap: 16, paddingBottom: 48 }}>
      {/* 1. 3 Executive KPI Cards (Serasi dengan Dashboard, Pesanan Ekspor & Persetujuan) */}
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
            boxShadow: `inset 0 3px 0 0 ${hsVerification.lartasRequired ? "#f59e0b" : "#0d9488"}, 0 2px 8px -2px rgba(15,41,66,0.06)`,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            cursor: "default",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500, letterSpacing: "-0.01em" }}>
              Status HS &amp; Lartas
            </span>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                background: hsVerification.lartasRequired ? "#fffbeb" : "#f0fdfa",
                border: hsVerification.lartasRequired ? "1px solid #fde68a" : "1px solid #99f6e4",
                color: hsVerification.lartasRequired ? "#d97706" : "#0f766e",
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
            className="kpi-value-clean"
            style={{
              fontSize: 20,
              fontWeight: 600,
              color: "#0f172a",
              letterSpacing: "-0.02em",
              lineHeight: 1.25,
            }}
          >
            {lartasShortLabel}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
            <span
              className="mono-code"
              style={{
                background: "#f1f5f9",
                color: "#334155",
                border: "1px solid #dce6f2",
                padding: "1.5px 6px",
                borderRadius: 5,
                fontWeight: 600,
                fontSize: 11,
              }}
            >
              HS {shipment.hsCode || "-"}
            </span>
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {hsVerification.alignmentStatus}
            </span>
          </div>
        </div>

        {/* KPI 2: Kesiapan Izin Ekspor */}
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
            <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500, letterSpacing: "-0.01em" }}>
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
            className="kpi-value-clean"
            style={{
              fontSize: 20,
              fontWeight: 600,
              color: "#0f172a",
              letterSpacing: "-0.02em",
              lineHeight: 1.25,
            }}
          >
            {criticalAlerts.length} Item
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#64748b" }}>
            <span
              style={{
                background: criticalAlerts.length > 0 ? "#fffbeb" : "#ecfdf5",
                color: criticalAlerts.length > 0 ? "#b45309" : "#047857",
                border: criticalAlerts.length > 0 ? "1px solid #fde68a" : "1px solid #a7f3d0",
                padding: "1.5px 6px",
                borderRadius: 5,
                fontWeight: 600,
              }}
            >
              {validPermitCount}/4 Aktif
            </span>
            <span>{criticalAlerts.length > 0 ? "Segera perpanjang" : "Tidak ada kedaluwarsa"}</span>
          </div>
        </div>

        {/* KPI 3: Navigasi Cepat Kepatuhan */}
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #dce6f2",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "inset 0 3px 0 0 #2563eb, 0 2px 8px -2px rgba(15,41,66,0.06)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12.5, color: "#64748b", fontWeight: 500, letterSpacing: "-0.01em" }}>
              Tindak Lanjut Kepatuhan
            </span>
            <span
              style={{
                background: "#f0fdfa",
                color: "#0f766e",
                border: "1px solid #99f6e4",
                padding: "1.5px 7px",
                borderRadius: 5,
                fontSize: 11,
                fontWeight: 600,
                cursor: "default",
              }}
            >
              {shipment.buyerCountry || "Global"}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className="btn-primary"
              style={{ padding: "6px 12px", fontSize: 12, flex: "1 1 auto" }}
              onClick={() => navigate("risk")}
            >
              <span>Risk Center H-7</span>
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "6px 12px", fontSize: 12, flex: "1 1 auto" }}
              onClick={() => navigate("audit_vault")}
            >
              <FolderArchive size={13} />
              <span>Audit Vault</span>
            </button>
          </div>
        </div>
      </div>

      {/* Peringatan Dini Izin (Hanya tampil jika ada izin mendekati kedaluwarsa) */}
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

      {/* 2. Grid Utama 2 Kolom Seimbang */}
      <div className="content-grid two-thirds" style={{ alignItems: "start" }}>
        {/* Panel Kiri: Verifikasi HS Code & Tarif FTA */}
        <section className="panel panel-padding" style={{ padding: "18px 20px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
              Verifikasi HS Code &amp; Tarif FTA
            </h3>
            <StatusPill tone={hsVerification.alignmentTone}>
              {hsVerification.alignmentStatus}
            </StatusPill>
          </div>

          <div className="form-grid two ef-form" style={{ marginBottom: 16, gap: 12 }}>
            <label>
              <span>Komoditas</span>
              <input
                type="text"
                value={shipment.product}
                onChange={(e) => update("product", e.target.value)}
                placeholder="Contoh: Organic Coconut Sugar"
              />
            </label>
            <label>
              <span>HS Code (BTKI)</span>
              <input
                type="text"
                className="mono-code"
                value={shipment.hsCode}
                onChange={(e) => update("hsCode", e.target.value)}
                placeholder="Contoh: 1702.90.91"
              />
            </label>
            <label>
              <span>Negara Tujuan</span>
              <input
                type="text"
                value={shipment.buyerCountry}
                onChange={(e) => update("buyerCountry", e.target.value)}
                placeholder="Contoh: Belanda / Jepang"
              />
            </label>
            <label>
              <span>Preset Komoditas</span>
              <select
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

          {/* Hasil Analisis HS Code & Dokumen Wajib */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div
              style={{
                padding: "13px 14px",
                borderRadius: 10,
                background: "#f8fbff",
                border: "1px solid #dce6f2",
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
                <b style={{ fontSize: 13, color: "#0f172a", display: "flex", alignItems: "center", gap: 6 }}>
                  <Scale size={14} style={{ color: "#0f766e" }} /> Klasifikasi &amp; Status Lartas
                </b>
                <StatusPill tone={hsVerification.lartasRequired ? "amber" : "green"}>
                  {hsVerification.lartasStatus}
                </StatusPill>
              </div>
              <p style={{ margin: "0 0 8px", fontSize: 12.5, color: "#475569", lineHeight: 1.5 }}>
                {hsVerification.summaryNote}
              </p>
              <div
                style={{
                  fontSize: 12,
                  color: "#0f766e",
                  fontWeight: 600,
                  background: "#f0fdfa",
                  border: "1px solid #99f6e4",
                  borderRadius: 7,
                  padding: "6px 10px",
                }}
              >
                Preferensi FTA: {hsVerification.destinationDutyHint}
              </div>
            </div>

            {hsVerification.alternativeHsCode && (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: 10,
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <b style={{ fontSize: 12.5, color: "#14532d", display: "flex", alignItems: "center", gap: 6 }}>
                    <FileCheck2 size={14} /> Alternatif Legal ({hsVerification.alternativeHsCode})
                  </b>
                  {shipment.hsCode !== hsVerification.alternativeHsCode && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: "4px 10px", fontSize: 11.5 }}
                      onClick={() => applyRecommendedHs(hsVerification.alternativeHsCode!)}
                    >
                      Pakai {hsVerification.alternativeHsCode}
                    </button>
                  )}
                </div>
                <p style={{ margin: "6px 0 0", fontSize: 12, color: "#166534", lineHeight: 1.45 }}>
                  {hsVerification.alternativeReason}
                  {hsVerification.estimatedDutySavings ? ` · ${hsVerification.estimatedDutySavings}` : ""}
                </p>
              </div>
            )}

            <div
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                background: "#ffffff",
                border: "1px solid #dce6f2",
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "#0f172a", marginBottom: 8 }}>
                Dokumen Kepatuhan yang Perlu Disiapkan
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
          </div>
        </section>

        {/* Panel Kanan: Masa Berlaku Izin Ekspor */}
        <section className="panel panel-padding" style={{ padding: "18px 20px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 14,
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

          <div className="ef-form" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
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
            ).map((item, idx) => {
              const statusItem = permitStatuses[idx];
              const badgeTone =
                statusItem.severity === "valid"
                  ? "green"
                  : statusItem.severity === "expiring_soon"
                    ? "amber"
                    : statusItem.severity === "expired"
                      ? "red"
                      : "gray";

              return (
                <div
                  key={item.numKey}
                  style={{
                    padding: "11px 12px",
                    borderRadius: 10,
                    background:
                      statusItem.severity === "expired"
                        ? "#fef2f2"
                        : statusItem.severity === "expiring_soon"
                          ? "#fffbeb"
                          : "#f8fafc",
                    border:
                      statusItem.severity === "expired"
                        ? "1px solid #fecaca"
                        : statusItem.severity === "expiring_soon"
                          ? "1px solid #fde68a"
                          : "1px solid #dce6f2",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <b style={{ fontSize: 12.5, color: "#0f172a" }}>{item.label}</b>
                    <StatusPill tone={badgeTone}>
                      {statusItem.severity === "expired" || statusItem.severity === "expiring_soon" ? (
                        <AlertTriangle size={11} />
                      ) : statusItem.severity === "valid" ? (
                        <CheckCircle2 size={11} />
                      ) : null}
                      {statusItem.statusLabel}
                    </StatusPill>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1fr", gap: 8 }}>
                    <label style={{ fontSize: 11.5, color: "#64748b" }}>
                      No. Sertifikat
                      <input
                        type="text"
                        placeholder={item.placeholder}
                        value={permits[item.numKey] || ""}
                        onChange={(e) => updatePermitField(item.numKey, e.target.value)}
                        style={{ marginTop: 4 }}
                      />
                    </label>
                    <label style={{ fontSize: 11.5, color: "#64748b" }}>
                      Berlaku Sampai
                      <input
                        type="date"
                        value={permits[item.expKey] || ""}
                        onChange={(e) => updatePermitField(item.expKey, e.target.value)}
                        style={{ marginTop: 4 }}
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
