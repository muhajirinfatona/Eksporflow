import type { ApprovalDecision } from "@/hooks/useWorkspaceFlow";
import { buildPreShipmentTimeline } from "@shared/exportCompliance";
import { formatMoney } from "@shared/format";
import type { Pricing } from "@shared/pricing";
import type {
  LegalChecklist,
  RiskEvaluation,
  ScreenId,
} from "@shared/risk";
import type { ContainerCalc, Shipment } from "@shared/shipment";
import {
  ArrowUpRight,
  Bot,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  FileSearch,
  MailCheck,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { StatusPill } from "./Primitives";

const LEGAL_ITEMS: { key: keyof LegalChecklist; label: string; detail: string }[] = [
  {
    key: "hsCodeReviewed",
    label: "HS Code dikonfirmasi",
    detail: "Verifikasi tarif & klasifikasi bersama PPJK / Bea Cukai.",
  },
  {
    key: "originEvidence",
    label: "Bukti asal barang (COO / e-SKA)",
    detail: "Dokumen asal barang & sertifikat mutu telah disiapkan.",
  },
  {
    key: "paymentTermsReviewed",
    label: "Terms pembayaran direview",
    detail: "Klausul DP, jatuh tempo, dan syarat rilis dokumen terverifikasi.",
  },
  {
    key: "sanctionsScreened",
    label: "Screening buyer & negara tujuan",
    detail: "Pemeriksaan daftar sanksi dan pembatasan perdagangan selesai.",
  },
];

export function RiskModule({
  shipment,
  update,
  pricing,
  navigate,
  legalChecklist,
  toggleLegalCheck,
  evaluation,
  effectiveApprovalStatus,
}: {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  pricing: Pricing;
  container: ContainerCalc;
  navigate: (screen: ScreenId) => void;
  legalChecklist: LegalChecklist;
  toggleLegalCheck: (key: keyof LegalChecklist) => void;
  evaluation: RiskEvaluation;
  effectiveApprovalStatus: ApprovalDecision;
}) {
  const addScreeningEvidence = (file?: File) => {
    if (!file) return;
    if (!/pdf|image|msword|officedocument|text/.test(file.type) && !/\.(pdf|png|jpe?g|docx?|txt)$/i.test(file.name)) {
      toast.error("Format bukti belum didukung", {
        description: "Gunakan PDF, gambar, DOC/DOCX, atau TXT.",
      });
      return;
    }
    if (!shipment.attachments.includes(file.name)) {
      update("attachments", [...shipment.attachments, file.name]);
    }
    toast.success("Bukti screening ditambahkan", {
      description: `${file.name} tercatat sebagai lampiran audit ${shipment.reference}.`,
    });
  };

  const { checks, passed, total, readinessPercent, riskLevel, hasPoEvidence, hasEmailEvidence } =
    evaluation;

  const preShipmentTimeline = buildPreShipmentTimeline(shipment.preShipmentSchedule);

  const updatePreShipmentSchedule = (patch: Partial<NonNullable<Shipment["preShipmentSchedule"]>>) => {
    update("preShipmentSchedule", {
      etdDate: preShipmentTimeline.etdDate,
      pebClosingDate: preShipmentTimeline.pebClosingDate,
      completedIds: shipment.preShipmentSchedule?.completedIds || [],
      ...patch,
    });
  };

  const toggleTimelineStep = (milestoneId: string) => {
    const existing = shipment.preShipmentSchedule?.completedIds || [];
    const next = existing.includes(milestoneId)
      ? existing.filter((id) => id !== milestoneId)
      : [...existing, milestoneId];
    updatePreShipmentSchedule({ completedIds: next });
  };

  const statusMeta =
    riskLevel === "Review complete — verify"
      ? {
          title: "Siap Pengapalan — Verifikasi Akhir",
          badge: "Risiko Terkendali",
          accentBorder: "border-l-emerald-600",
          badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
          barClass: "bg-emerald-600",
          scoreText: "text-emerald-700",
        }
      : riskLevel === "Review required"
        ? {
            title: "Perlu Tinjauan Kontrol",
            badge: "Perlu Tinjauan",
            accentBorder: "border-l-amber-500",
            badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
            barClass: "bg-amber-500",
            scoreText: "text-amber-700",
          }
        : {
            title: "Perlu Perhatian Tinggi",
            badge: "Prioritas Tinggi",
            accentBorder: "border-l-red-500",
            badgeClass: "bg-red-50 text-red-700 border-red-200",
            barClass: "bg-red-500",
            scoreText: "text-red-600",
          };

  const refLabel = shipment.reference?.trim() || "Transaksi Aktif";

  return (
    <div className="module-stack">
      <section
        className={`panel panel-padding border-l-4 ${statusMeta.accentBorder} flex flex-wrap items-center justify-between gap-4`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="eyebrow">KONTROL RISIKO EKSPOR</span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusMeta.badgeClass}`}
            >
              {statusMeta.badge}
            </span>
          </div>
          <h2 className="mt-1.5 mb-1 text-lg font-bold text-slate-900">{statusMeta.title}</h2>
          <p className="m-0 text-[13px] text-slate-600">
            <b className="text-slate-900">{passed} dari {total}</b> kontrol internal terpenuhi untuk{" "}
            <span className="font-semibold text-slate-800">{refLabel}</span>.
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <div className="w-28">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
              <span>Kesiapan</span>
              <span className="font-semibold text-slate-700">{passed}/{total}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${statusMeta.barClass}`}
                style={{ width: `${readinessPercent}%` }}
              />
            </div>
          </div>
          <div className="text-right border-l border-slate-200 pl-4">
            <strong className={`block text-2xl font-bold leading-none ${statusMeta.scoreText}`}>
              {readinessPercent}%
            </strong>
            <span className="block mt-1 text-[11px] text-slate-500 font-medium">Skor Kontrol</span>
          </div>
        </div>
      </section>

      <div className="content-grid two-thirds items-start">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">PEMERIKSAAN PRA-PENGAPALAN</span>
              <h3>Temuan aktif &amp; alasan sumber</h3>
            </div>
            <ShieldAlert size={18} className="panel-spark" />
          </div>
          <div className="risk-list">
            {checks.map((check) => (
              <button
                type="button"
                className={`risk-row ${check.ok ? "ok" : "warning"}`}
                key={check.key}
                onClick={() => navigate(check.targetScreen)}
              >
                <span className="risk-icon">
                  {check.ok ? <Check size={15} /> : <ShieldAlert size={15} />}
                </span>
                <span>
                  <b>{check.label}</b>
                  <small>{check.detail}</small>
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                    check.ok
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {check.ok ? "Sesuai" : "Tinjau"}
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </section>

        <div className="module-stack">
          <section className="panel panel-padding">
            <div className="panel-head">
              <div>
                <span className="eyebrow">PANDUAN OPERASIONAL</span>
                <h3>Guardrails operasional ekspor</h3>
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              <div className="py-3 first:pt-0 last:pb-0">
                <b className="block text-[13px] font-semibold text-slate-900">
                  Konsistensi Dokumen (3-Way Check)
                </b>
                <p className="mt-1 mb-0 text-[12px] text-slate-500 leading-relaxed">
                  Pastikan kuantitas, HS Code, dan pelabuhan tujuan identik di Invoice, Packing List, dan B/L.
                </p>
              </div>
              <div className="py-3 first:pt-0 last:pb-0">
                <b className="block text-[13px] font-semibold text-slate-900">
                  Dokumentasi Stuffing &amp; Segel
                </b>
                <p className="mt-1 mb-0 text-[12px] text-slate-500 leading-relaxed">
                  Simpan foto kontainer dan nomor seal resmi untuk perlindungan klaim asuransi.
                </p>
              </div>
              <div className="py-3 first:pt-0 last:pb-0">
                <b className="block text-[13px] font-semibold text-slate-900">
                  Validasi Kepabeanan &amp; Lartas
                </b>
                <p className="mt-1 mb-0 text-[12px] text-slate-500 leading-relaxed">
                  Konfirmasi HS Code dan regulasi impor negara tujuan bersama PPJK sebelum pengajuan PEB.
                </p>
              </div>
              <div className="py-3 first:pt-0 last:pb-0">
                <b className="block text-[13px] font-semibold text-slate-900">
                  Otorisasi Harga &amp; Margin
                </b>
                <p className="mt-1 mb-0 text-[12px] text-slate-500 leading-relaxed">
                  Perubahan Incoterm atau diskon di atas batas standar wajib disetujui manajemen.
                </p>
              </div>
            </div>
          </section>

          <section className="panel panel-padding">
            <div className="panel-head">
              <div>
                <span className="eyebrow">BUKTI DOKUMEN TRANSAKSI</span>
                <h3>Kelengkapan Arsip Buyer &amp; PO</h3>
              </div>
              <FileSearch size={18} className="panel-spark" />
            </div>
            <div className="screening-status">
              <div className={hasPoEvidence ? "verified" : "pending"}>
                <MailCheck size={15} />
                <span>
                  <b>PO / Purchase Order</b>
                  <small>
                    {hasPoEvidence
                      ? "Berkas PO terdeteksi di arsip lampiran transaksi."
                      : "Tambahkan berkas PO dengan nama file yang jelas."}
                  </small>
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                    hasPoEvidence
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {hasPoEvidence ? "Tercatat" : "Belum"}
                </span>
              </div>
              <div className={hasEmailEvidence ? "verified" : "pending"}>
                <MessageCircle size={15} />
                <span>
                  <b>Konfirmasi email / korespondensi buyer</b>
                  <small>
                    {hasEmailEvidence
                      ? "Bukti komunikasi terdeteksi di arsip lampiran transaksi."
                      : "Tambahkan export email atau konfirmasi tertulis buyer."}
                  </small>
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                    hasEmailEvidence
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {hasEmailEvidence ? "Tercatat" : "Belum"}
                </span>
              </div>
            </div>
            <label className="upload-button screening-upload">
              <UploadCloud size={15} /> Tambah bukti pemeriksaan
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                onChange={(event) => {
                  addScreeningEvidence(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </section>
        </div>
      </div>

      <div className="content-grid two-thirds items-start">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">VERIFIKASI LEGAL &amp; KEPATUHAN</span>
              <h3>Checklist Verifikasi Internal</h3>
            </div>
            <ShieldCheck size={18} className="panel-spark" />
          </div>
          <div className="legal-checklist">
            {LEGAL_ITEMS.map((item) => (
              <label className="legal-check-row" key={item.key}>
                <input
                  type="checkbox"
                  checked={Boolean(legalChecklist[item.key])}
                  onChange={() => toggleLegalCheck(item.key)}
                />
                <span>
                  <b>{item.label}</b>
                  <small>{item.detail}</small>
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                    legalChecklist[item.key]
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {legalChecklist[item.key] ? "Terverifikasi" : "Tinjau"}
                </span>
              </label>
            ))}
          </div>
        </section>

        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">RINGKASAN AUDIT</span>
              <h3>Ringkasan kontrol {refLabel}</h3>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Status Shipment
              </span>
              <b className="block mt-1 text-[13px] text-slate-900">{shipment.shipmentStatus}</b>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Incoterm
              </span>
              <b className="block mt-1 text-[13px] text-slate-900">{shipment.incoterm}</b>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Checklist Internal
              </span>
              <b className="block mt-1 text-[13px] text-slate-900">
                {Object.values(legalChecklist).filter(Boolean).length} / 4 ditandai
              </b>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Persetujuan Quote
              </span>
              <b className="block mt-1 text-[13px] text-slate-900">{effectiveApprovalStatus}</b>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[12px] text-slate-500">
            <span>Penawaran Aktif</span>
            <b className="text-slate-900">{formatMoney(pricing.active.offer, shipment.currency)}</b>
          </div>
          <div className="flex flex-col gap-2 mt-4">
            <button type="button" className="save-button w-full justify-center" onClick={() => navigate("finance")}>
              <Wallet size={14} /> Lanjut ke Keuangan &amp; AR <ArrowUpRight size={14} />
            </button>
            <button type="button" className="ghost-button w-full justify-center" onClick={() => navigate("advisor")}>
              <Bot size={14} /> Diskusikan Temuan di AI Advisor
            </button>
          </div>
        </section>
      </div>

      {/* Timeline Checkpoint Pra-Pengiriman (H-7 hingga Closing PEB) */}
      <section className="panel panel-padding">
        <div className="panel-head">
          <div>
            <span className="eyebrow">TIMELINE CHECKPOINT PRA-PENGIRIMAN (H-7 S/D CLOSING PEB)</span>
            <h3>Pelacak Batas Waktu ETD &amp; Pengajuan PEB</h3>
          </div>
          <StatusPill tone={preShipmentTimeline.completionPercent === 100 ? "green" : "amber"}>
            <Clock size={12} /> {preShipmentTimeline.completedCount}/
            {preShipmentTimeline.milestones.length} Tahap Selesai (
            {preShipmentTimeline.completionPercent}%)
          </StatusPill>
        </div>

        <div
          className="ef-form"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
            marginBottom: 14,
            padding: 12,
            borderRadius: 10,
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
          }}
        >
          <label style={{ fontSize: 12, color: "#475569" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
              <CalendarClock size={13} /> Rencana ETD Kapal (H-0)
            </span>
            <input
              type="date"
              value={preShipmentTimeline.etdDate}
              onChange={(e) => updatePreShipmentSchedule({ etdDate: e.target.value })}
              style={{ marginTop: 4 }}
            />
          </label>
          <label style={{ fontSize: 12, color: "#475569" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
              <CalendarClock size={13} /> Batas Closing PEB &amp; Gate-In (H-2)
            </span>
            <input
              type="date"
              value={preShipmentTimeline.pebClosingDate}
              onChange={(e) => updatePreShipmentSchedule({ pebClosingDate: e.target.value })}
              style={{ marginTop: 4 }}
            />
          </label>
        </div>

        <div className="module-stack" style={{ gap: 8 }}>
          {preShipmentTimeline.milestones.map((ms) => {
            const pillTone =
              ms.urgency === "completed"
                ? "green"
                : ms.urgency === "overdue"
                  ? "red"
                  : ms.urgency === "due_soon"
                    ? "amber"
                    : "blue";
            const dueLabel =
              ms.urgency === "completed"
                ? "Selesai"
                : ms.daysUntilDue < 0
                  ? `Lewat ${Math.abs(ms.daysUntilDue)} hari`
                  : ms.daysUntilDue === 0
                    ? "Jatuh Tempo Hari Ini!"
                    : `H-${ms.daysUntilDue}`;

            return (
              <div
                key={ms.id}
                className={`legal-check-row ${ms.completed ? "done" : ""}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    cursor: "pointer",
                    flex: 1,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={ms.completed}
                    onChange={() => toggleTimelineStep(ms.id)}
                  />
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span
                        className="mono-code"
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: "#0f2942",
                          background: "#e2e8f0",
                          padding: "1px 6px",
                          borderRadius: 4,
                        }}
                      >
                        {ms.tag}
                      </span>
                      <b>{ms.title}</b>
                      <small style={{ color: "#64748b" }}>Target: {ms.dueDateIso}</small>
                    </div>
                    <small style={{ display: "block", marginTop: 2 }}>{ms.detail}</small>
                  </div>
                </label>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <StatusPill tone={pillTone}>{dueLabel}</StatusPill>
                  <button
                    type="button"
                    className="table-inline-btn"
                    onClick={() => navigate(ms.targetScreen)}
                  >
                    Buka →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>


    </div>
  );
}
