import { StatusPill } from "@/components/workspace/Primitives";
import { calculateContainer } from "@shared/container";
import { formatMoney } from "@shared/format";
import { calculatePricing } from "@shared/pricing";
import type { ScreenId } from "@shared/risk";
import type { Shipment } from "@shared/shipment";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Copy,
  FileCheck,
  FileSearch,
  Info,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  Stamp,
  UploadCloud,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

interface DocumentScrutinyModuleProps {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
}

export interface DiscrepancyItem {
  id: string;
  field: string;
  internalValue: string;
  draftBlValue: string;
  severity: "error" | "warning" | "pass";
  description: string;
  demurrageRisk: string;
}

export function DocumentScrutinyModule({
  shipment,
  update,
  navigate,
}: DocumentScrutinyModuleProps) {
  const [activeTab, setActiveTab] = useState<"ocr_scrutiny" | "tt_billing">("ocr_scrutiny");
  const [isSimulatingOcr, setIsSimulatingOcr] = useState<boolean>(false);
  const [draftBlResolved, setDraftBlResolved] = useState<boolean>(false);
  const [dpPercent, setDpPercent] = useState<number>(30);
  const [forwarderEmail, setForwarderEmail] = useState<string>("docs-ops@forwarder-line.example");
  const [isEmailSending, setIsEmailSending] = useState<boolean>(false);

  const pricing = useMemo(() => calculatePricing(shipment), [shipment]);
  const container = useMemo(() => calculateContainer(shipment), [shipment]);

  const draftBlNumber = shipment.blNumber?.trim() || "MEDU-JKT-892104-E";
  const forwarderName =
    shipment.vesselName?.trim()
      ? `Forwarder · Vessel ${shipment.vesselName.trim()}`
      : "MSC / Freight Forwarder";
  const internalGrossWeightKg = Math.round(container.totalWeight || 24800);
  const blGrossWeight = draftBlResolved
    ? `${internalGrossWeightKg.toLocaleString("en-US")} kg`
    : `${(internalGrossWeightKg + 50).toLocaleString("en-US")} kg`;

  const discrepancies: DiscrepancyItem[] = useMemo(
    () => [
      {
        id: "disc-01",
        field: "Gross Weight (Berat Kotor Total)",
        internalValue: `${internalGrossWeightKg.toLocaleString("en-US")} kg (Packing List)`,
        draftBlValue: `${blGrossWeight} (Draft B/L Forwarder)`,
        severity: draftBlResolved ? "pass" : "error",
        description: draftBlResolved
          ? "Berat kotor pada draf B/L revisi telah sesuai 100% dengan Packing List."
          : "Terdeteksi selisih +50 kg antara Packing List dan draf B/L. Bea Cukai pelabuhan tujuan dapat menahan kontainer untuk pemeriksaan VGM.",
        demurrageRisk: draftBlResolved
          ? "Risiko VGM teratasi."
          : "Potensi denda demurrage & detention USD $150/hari bila dokumen tertahan.",
      },
      {
        id: "disc-02",
        field: "Nomor Segel Kontainer (Seal Number)",
        internalValue: shipment.sealNumber || "ID-SEAL-889102",
        draftBlValue: draftBlResolved
          ? shipment.sealNumber || "ID-SEAL-889102"
          : "TIDAK DITAMPILKAN DI DRAF",
        severity: draftBlResolved ? "pass" : "warning",
        description: draftBlResolved
          ? "Nomor segel kontainer sudah tercantum konsisten di final draft B/L."
          : "Forwarder belum mencantumkan nomor seal fisik kontainer pada draf B/L. Wajib dilengkapi sebelum final B/L dikunci.",
        demurrageRisk: draftBlResolved
          ? "Aman - Siap Gate-In."
          : "Risiko penolakan rilis muatan di terminal bongkar tujuan.",
      },
      {
        id: "disc-03",
        field: "Nama & Alamat Consignee (Importir)",
        internalValue: shipment.buyer || "Nordic Pantry AB",
        draftBlValue: shipment.buyer || "Nordic Pantry AB",
        severity: "pass",
        description: "Nama perusahaan, alamat, dan negara tujuan cocok 100% dengan Commercial Invoice.",
        demurrageRisk: "Aman - Sesuai korespondensi perbankan.",
      },
      {
        id: "disc-04",
        field: "Pelabuhan Muat & Pelabuhan Bongkar (POL / POD)",
        internalValue: `${shipment.namedPlace || "Tanjung Priok, Jakarta"} -> ${shipment.destination || "Port of Destination"}`,
        draftBlValue: `${shipment.namedPlace || "Tanjung Priok, Jakarta"} -> ${shipment.destination || "Port of Destination"}`,
        severity: "pass",
        description: "Rute pelayaran laut sesuai kesepakatan Sales Contract & Shipping Instruction.",
        demurrageRisk: "Aman - Tidak ada deviasi rute.",
      },
    ],
    [
      internalGrossWeightKg,
      blGrossWeight,
      draftBlResolved,
      shipment.sealNumber,
      shipment.buyer,
      shipment.namedPlace,
      shipment.destination,
    ],
  );

  const issueCount = discrepancies.filter((d) => d.severity !== "pass").length;

  const revisionRequestText = useMemo(
    () =>
      `Kepada Yth. Tim Operasional ${forwarderName}\nPerihal: Permintaan Revisi Draf B/L No. ${draftBlNumber} (Ref: ${shipment.reference || "Draft"})\n\nBerdasarkan validasi silang sistem EksporFlow (Commercial Invoice & Packing List), mohon lakukan koreksi sebelum B/L dikunci:\n1. Gross Weight tertulis ${(internalGrossWeightKg + 50).toLocaleString("en-US")} kg, mohon sesuaikan menjadi ${internalGrossWeightKg.toLocaleString("en-US")} kg sesuai Packing List resmi.\n2. Mohon cantumkan Nomor Segel (Seal No.) fisik kontainer: ${shipment.sealNumber || "ID-SEAL-889102"}.\n\nMohon kirimkan draf revisi sebelum vessel cut-off time agar terhindar dari biaya amandemen & demurrage.\n\nHormat kami,\n${shipment.signatoryName || "Tim Operasional"} · ${shipment.exporter || "Eksportir"}`,
    [
      forwarderName,
      draftBlNumber,
      shipment.reference,
      internalGrossWeightKg,
      shipment.sealNumber,
      shipment.signatoryName,
      shipment.exporter,
    ],
  );

  const handleRunOcrScrutiny = (resolveIssues: boolean) => {
    setIsSimulatingOcr(true);
    setTimeout(() => {
      setIsSimulatingOcr(false);
      setDraftBlResolved(resolveIssues);
      toast.success(
        resolveIssues
          ? "Draf B/L Revisi Lolos Validasi 3-Way!"
          : "Simulasi AI OCR Scrutiny Selesai — Temuan Terdeteksi",
        {
          description: resolveIssues
            ? "Seluruh field berat, segel, consignee, dan pelabuhan cocok 100%."
            : "Notifikasi revisi otomatis aktif sebelum draf final B/L dikunci.",
        },
      );
    }, 650);
  };

  const handleToggleScannedStamp = () => {
    const next = !shipment.includeScannedCopyStamp;
    update("includeScannedCopyStamp", next);
    toast.success(
      next
        ? "Cap Digital 'Scanned Copy' Diterapkan ke Dokumen!"
        : "Cap Digital 'Scanned Copy' Dinonaktifkan.",
      {
        description: next
          ? "Seluruh dokumen ekspor (PI, CI, PL, SI) kini dilengkapi stempel SCANNED COPY untuk penagihan T/T."
          : "Stempel SCANNED COPY dihapus dari preview dokumen.",
      },
    );
  };

  // TT Billing parameters terhubung langsung ke perhitungan Pricing transaksi aktif
  const totalValue = pricing.active.offer > 0 ? pricing.active.offer : 44400;
  const dpPaid = (totalValue * dpPercent) / 100;
  const balanceDue = Math.max(0, totalValue - dpPaid);

  const ttBillingEmailText = useMemo(
    () =>
      `Dear ${shipment.buyerPicName || shipment.buyer || "Accounts Payable Team"},\n\nPlease find attached the SCANNED COPY of our finalized Commercial Invoice, Packing List, and Bill of Lading (${draftBlNumber}) for shipment reference ${shipment.reference || "Export Order"}.\n\nSETTLEMENT SUMMARY (${shipment.currency}):\n• Total Contract Value (${shipment.incoterm}): ${formatMoney(totalValue, shipment.currency)}\n• Initial Deposit Received (${dpPercent}%): ${formatMoney(dpPaid, shipment.currency)}\n• Remaining T/T Balance Due (${100 - dpPercent}%): ${formatMoney(balanceDue, shipment.currency)}\n\nREMITTANCE BANK ACCOUNT:\n• Bank: ${shipment.bankName || "PT. Bank Mandiri (Persero) Tbk"}\n• SWIFT Code: ${shipment.bankSwift || "BMRIIDJA"}\n• Account Name: ${shipment.exporter || "Indonesian Exporter"}\n• Account No.: ${shipment.bankAccountNo || "152-00-9876543-2"}\n\nUpon receipt of your SWIFT TT copy, we will proceed with Telex Release / courier of original export documents.\n\nBest regards,\n${shipment.signatoryName || "Export Finance"} · ${shipment.exporter || ""}`,
    [
      shipment.buyerPicName,
      shipment.buyer,
      draftBlNumber,
      shipment.reference,
      shipment.currency,
      shipment.incoterm,
      totalValue,
      dpPercent,
      dpPaid,
      balanceDue,
      shipment.bankName,
      shipment.bankSwift,
      shipment.exporter,
      shipment.bankAccountNo,
      shipment.signatoryName,
    ],
  );

  const handleCopyRevision = async () => {
    try {
      await navigator.clipboard.writeText(revisionRequestText);
      toast.success("Notifikasi Permintaan Revisi B/L Disalin", {
        description: "Siap dikirim ke Forwarder sebelum draf final dikunci pelayaran.",
      });
    } catch {
      toast.error("Gagal menyalin ke clipboard.");
    }
  };

  const handleSendTtBilling = async () => {
    setIsEmailSending(true);
    try {
      await navigator.clipboard.writeText(ttBillingEmailText);
    } catch {
      // Abaikan jika browser memblokir clipboard
    }
    setTimeout(() => {
      setIsEmailSending(false);
      toast.success("Draf Tagihan Pelunasan T/T Disiapkan!", {
        description: `Teks penagihan sisa ${formatMoney(balanceDue, shipment.currency)} disalin. Lampirkan PDF berstempel SCANNED COPY pada email Anda.`,
      });
    }, 550);
  };

  return (
    <div className="module-stack" style={{ gap: 16 }}>
      {/* Sub-Navigation Bar */}
      <div
        className="panel panel-padding"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div className="clean-tabs">
          <button
            type="button"
            className={activeTab === "ocr_scrutiny" ? "active" : ""}
            onClick={() => setActiveTab("ocr_scrutiny")}
          >
            <FileSearch size={14} /> Pemeriksaan Draf B/L (3-Way)
          </button>
          <button
            type="button"
            className={activeTab === "tt_billing" ? "active" : ""}
            onClick={() => setActiveTab("tt_billing")}
          >
            <Stamp size={14} /> Cap Scanned Copy &amp; Tagihan T/T
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <StatusPill tone={issueCount > 0 ? "amber" : "green"}>
            {issueCount > 0 ? `${issueCount} Temuan Perlu Revisi` : "3-Way Lolos Sempurna"}
          </StatusPill>
          <button type="button" className="ghost-button" onClick={() => navigate("audit_vault")}>
            Audit Vault →
          </button>
        </div>
      </div>

      {/* TAB 1: OCR SCRUTINY & NOTIFIKASI REVISI OTOMATIS */}
      {activeTab === "ocr_scrutiny" && (
        <div className="module-stack" style={{ gap: 14 }}>
          {/* Alert Notifikasi Revisi Otomatis Sebelum Kunci Final */}
          {issueCount > 0 && (
            <section className="panel panel-padding border-l-4 border-l-red-500 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 max-w-2xl">
                <div className="w-8 h-8 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                  <BellRing size={16} className="text-red-600" />
                </div>
                <div className="text-[13px] text-slate-700 leading-snug">
                  <b className="text-slate-900">{issueCount} ketidaksesuaian</b> pada Draft B/L{" "}
                  <span className="mono-code text-slate-900 font-semibold">{draftBlNumber}</span> — kirim koreksi sebelum Final B/L diterbitkan.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="save-button"
                  style={{ background: "#dc2626" }}
                  onClick={handleCopyRevision}
                >
                  <Copy size={13} /> Salin Surat Revisi
                </button>
                <a
                  href={`mailto:${encodeURIComponent(forwarderEmail)}?subject=${encodeURIComponent(
                    `Revisi Draft B/L ${draftBlNumber} (${shipment.reference || "Ekspor"})`,
                  )}&body=${encodeURIComponent(revisionRequestText)}`}
                  className="ghost-button"
                  style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <Mail size={13} /> Email Forwarder
                </a>
              </div>
            </section>
          )}

          {/* Panel OCR & Snapshot */}
          <section className="panel panel-padding">
            <div className="panel-head">
              <div>
                <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <UploadCloud size={17} style={{ color: "#0f2942" }} />
                  Hasil Pencocokan 3-Way (B/L · CI · PL)
                </h3>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button
                  type="button"
                  disabled={isSimulatingOcr}
                  onClick={() => handleRunOcrScrutiny(false)}
                  className="ghost-button"
                >
                  <RefreshCw size={13} className={isSimulatingOcr ? "animate-spin" : ""} />{" "}
                  Simulasi Temuan
                </button>
                <button
                  type="button"
                  disabled={isSimulatingOcr}
                  onClick={() => handleRunOcrScrutiny(true)}
                  className="save-button"
                >
                  <CheckCircle2 size={13} /> Verifikasi Lolos 100%
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 block">
                  Nomor Draft B/L
                </span>
                <b className="text-xs font-mono text-slate-900 block mt-1">{draftBlNumber}</b>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 block">
                  Forwarder / Pelayaran
                </span>
                <b className="text-xs text-slate-900 block mt-1 truncate" title={forwarderName}>
                  {forwarderName}
                </b>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 block mb-1">
                  Email Forwarder
                </label>
                <input
                  type="email"
                  className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-900 font-medium focus:border-sky-500 focus:outline-none"
                  value={forwarderEmail}
                  onChange={(e) => setForwarderEmail(e.target.value)}
                />
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 block">
                  Status 3-Way
                </span>
                <b className={`text-xs block mt-1 ${issueCount === 0 ? "text-emerald-700" : "text-amber-700"}`}>
                  {issueCount === 0 ? "100% Konsisten" : `${issueCount} Item Perlu Koreksi`}
                </b>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Parameter &amp; Catatan</th>
                    <th className="py-2.5 px-4">Data Internal (CI / PL)</th>
                    <th className="py-2.5 px-4">Draft B/L</th>
                    <th className="py-2.5 px-4">Status &amp; Risiko</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[12.5px]">
                  {discrepancies.map((disc) => {
                    const badgeClass =
                      disc.severity === "error"
                        ? "bg-red-50 text-red-700 border-red-200"
                        : disc.severity === "warning"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200";
                    const draftValueClass =
                      disc.severity === "error"
                        ? "text-red-600"
                        : disc.severity === "warning"
                          ? "text-amber-700"
                          : "text-emerald-700";

                    return (
                      <tr
                        key={disc.id}
                        className={
                          disc.severity === "error"
                            ? "bg-red-50/20 hover:bg-slate-50/70 transition-colors"
                            : "hover:bg-slate-50/70 transition-colors"
                        }
                      >
                        <td className="py-3.5 px-4 align-middle max-w-xs">
                          <div className="font-semibold text-slate-900">{disc.field}</div>
                          <p className="mt-1 mb-0 text-[11.5px] text-slate-500 leading-relaxed">
                            {disc.description}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <span className="mono-code font-semibold text-slate-800">
                            {disc.internalValue}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <span className={`mono-code font-semibold ${draftValueClass}`}>
                            {disc.draftBlValue}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <div className="flex flex-col items-start gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeClass}`}
                            >
                              {disc.severity === "error" ? (
                                <AlertTriangle size={11} />
                              ) : disc.severity === "warning" ? (
                                <Info size={11} />
                              ) : (
                                <CheckCircle2 size={11} />
                              )}
                              {disc.severity === "error"
                                ? "Kritis"
                                : disc.severity === "warning"
                                  ? "Perlu Revisi"
                                  : "Cocok"}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 leading-snug">
                              <ShieldAlert
                                size={11}
                                className={
                                  disc.severity === "pass"
                                    ? "text-emerald-600 shrink-0"
                                    : "text-red-500 shrink-0"
                                }
                              />
                              <span>{disc.demurrageRisk}</span>
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: OTOMATISASI CAP SCANNED COPY & PENAGIHAN TT */}
      {activeTab === "tt_billing" && (
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Stamp size={17} style={{ color: "#0f2942" }} />
                Stempel &quot;SCANNED COPY&quot; &amp; Tagihan Pelunasan T/T
              </h3>
            </div>

            <button
              type="button"
              onClick={handleToggleScannedStamp}
              className="save-button"
              style={{
                background: shipment.includeScannedCopyStamp ? "#059669" : "#1D4ED8",
                borderColor: shipment.includeScannedCopyStamp ? "#059669" : "#1D4ED8",
              }}
            >
              <Stamp size={14} />
              {shipment.includeScannedCopyStamp
                ? "✓ Cap Scanned Copy Aktif di Dokumen"
                : "Aktifkan Cap 'SCANNED COPY'"}
            </button>
          </div>

          <div className="content-grid two-thirds" style={{ marginTop: 12 }}>
            {/* Kiri: Preview Stempel & Email Penagihan TT Otomatis */}
            <div className="module-stack" style={{ gap: 12 }}>
              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  padding: 16,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                }}
              >
                <span className="eyebrow" style={{ marginBottom: 10 }}>
                  SIMULASI CAP DIGITAL PADA DOKUMEN EKSPOR (PI / CI / PL / SI)
                </span>
                <div
                  style={{
                    border: "3px solid #dc2626",
                    borderRadius: 6,
                    padding: "8px 14px",
                    transform: "rotate(-5deg)",
                    color: "#dc2626",
                    background: "rgba(254, 242, 242, 0.85)",
                    margin: "8px 0 12px",
                  }}
                >
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.5, borderBottom: "1.5px solid #dc2626", paddingBottom: 2 }}>
                    OFFICIAL EXPORT DOCUMENT
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 900, letterSpacing: 1.2, padding: "4px 0" }}>
                    SCANNED COPY
                  </div>
                  <div style={{ fontSize: 9, fontWeight: 700, borderTop: "1.5px solid #dc2626", paddingTop: 2 }}>
                    NON-NEGOTIABLE · RELEASED FOR T/T SETTLEMENT
                  </div>
                </div>
                <small style={{ color: "#475569" }}>
                  Status pada tab Dokumen Ekspor:{" "}
                  <b style={{ color: shipment.includeScannedCopyStamp ? "#059669" : "#b45309" }}>
                    {shipment.includeScannedCopyStamp
                      ? "Aktif & Muncul Saat Cetak / PDF"
                      : "Belum Diaktifkan"}
                  </b>
                </small>
              </div>

              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  padding: 14,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <span className="eyebrow">DRAF OTOMATIS EMAIL TAGIHAN PELUNASAN T/T</span>
                  <StatusPill tone="blue">Sinkron dengan Pricing</StatusPill>
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    fontFamily: "var(--font-sans)",
                    fontSize: 12,
                    lineHeight: 1.55,
                    color: "#1e293b",
                  }}
                >
                  {ttBillingEmailText}
                </pre>
              </div>
            </div>

            {/* Kanan: Kalkulator Tagihan TT & Kirim */}
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                height: "fit-content",
              }}
            >
              <span className="eyebrow">RINCIAN SISA TAGIHAN PELUNASAN T/T</span>

              <label style={{ fontSize: 12, color: "#475569" }}>
                Persentase Uang Muka (DP Telah Diterima %)
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="ef-input-clean"
                  value={dpPercent}
                  onChange={(e) => setDpPercent(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  style={{ marginTop: 4 }}
                />
              </label>

              <div className="module-stack" style={{ gap: 8, padding: "10px 0", borderTop: "1px solid #e2e8f0", borderBottom: "1px solid #e2e8f0" }}>
                <div className="clean-kv">
                  <span>Nilai Total ({shipment.incoterm})</span>
                  <b>{formatMoney(totalValue, shipment.currency)}</b>
                </div>
                <div className="clean-kv">
                  <span>Deposit Masuk ({dpPercent}%)</span>
                  <b style={{ color: "#059669" }}>- {formatMoney(dpPaid, shipment.currency)}</b>
                </div>
                <div className="clean-kv">
                  <span>Sisa Wajib Lunasi ({100 - dpPercent}%)</span>
                  <b style={{ color: "#0f2942", fontSize: 15 }}>
                    {formatMoney(balanceDue, shipment.currency)}
                  </b>
                </div>
              </div>

              <div style={{ fontSize: 12, color: "#475569", lineHeight: 1.55 }}>
                <div>
                  Bank Penerima: <b>{shipment.bankName || "Bank Mandiri"}</b>
                </div>
                <div>
                  SWIFT: <b className="mono-code">{shipment.bankSwift || "BMRIIDJA"}</b> · Rek:{" "}
                  <b className="mono-code">{shipment.bankAccountNo || "152-00-9876543-2"}</b>
                </div>
                <div>
                  Email Buyer: <b>{shipment.buyerEmail || "(Belum diisi di Korespondensi)"}</b>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSendTtBilling}
                disabled={isEmailSending}
                className="save-button"
                style={{ width: "100%", justifyContent: "center" }}
              >
                <Send size={14} />{" "}
                {isEmailSending ? "Menyiapkan Tagihan..." : "Salin Draf Tagihan Pelunasan T/T"}
              </button>
              <a
                href={`mailto:${encodeURIComponent(shipment.buyerEmail || "")}?subject=${encodeURIComponent(
                  `T/T Balance Settlement & Scanned Copy Documents — ${shipment.reference || "Export"}`,
                )}&body=${encodeURIComponent(ttBillingEmailText)}`}
                className="ghost-button"
                style={{ width: "100%", justifyContent: "center", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <Mail size={14} /> Buka Tagihan di Email Client
              </a>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
