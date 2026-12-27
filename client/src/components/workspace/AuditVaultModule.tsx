import type { WorkspaceFlow } from "@/hooks/useWorkspaceFlow";
import {
  buildAuditVaultSummary,
  type AuditVaultCustomDoc,
  type AuditVaultFolderId,
} from "@shared/exportCompliance";
import type { ScreenId } from "@shared/risk";
import type { Shipment } from "@shared/shipment";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  FolderArchive,
  FolderOpen,
  Printer,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

interface AuditVaultModuleProps {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  flow: WorkspaceFlow;
  version: number;
  navigate: (screen: ScreenId) => void;
}

export function AuditVaultModule({
  shipment,
  update,
  flow,
  version,
  navigate,
}: AuditVaultModuleProps) {
  const [activeTab, setActiveTab] = useState<"folders" | "manual">("folders");
  const [folderFilter, setFolderFilter] = useState<"all" | AuditVaultFolderId>("all");
  const [selectedFolder, setSelectedFolder] = useState<AuditVaultFolderId>("03_kepabeanan_lartas");
  const [docTitle, setDocTitle] = useState("");
  const [docNumber, setDocNumber] = useState("");

  const vault = useMemo(
    () =>
      buildAuditVaultSummary(shipment, {
        version,
        approvalStatus: flow.effectiveApprovalStatus,
        dpConfirmed: flow.finance.dpConfirmed,
        settlementConfirmed: flow.finance.settlementConfirmed,
      }),
    [shipment, version, flow.effectiveApprovalStatus, flow.finance.dpConfirmed, flow.finance.settlementConfirmed],
  );

  const customDocs = shipment.auditVaultDocs || [];
  const refLabel = shipment.reference?.trim() || "Transaksi Ekspor";
  const isReady = vault.readinessPercent >= 80;

  const visibleFolders =
    folderFilter === "all"
      ? vault.folders
      : vault.folders.filter((f) => f.id === folderFilter);

  const handleAddArchiveDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) {
      toast.error("Masukkan judul atau nama dokumen arsip terlebih dahulu.");
      return;
    }
    const newEntry: AuditVaultCustomDoc = {
      id: `vault_${Date.now()}`,
      folder: selectedFolder,
      title: docTitle.trim(),
      docNumber: docNumber.trim() || undefined,
      addedAt: new Date().toISOString().slice(0, 10),
      source: "manual",
    };
    update("auditVaultDocs", [...customDocs, newEntry]);
    setDocTitle("");
    setDocNumber("");
    toast.success("Dokumen Dicatat ke Brankas Audit DJBC", {
      description: `${newEntry.title} tersimpan dalam indeks folder siap pemeriksaan.`,
    });
  };

  const handleRemoveCustomDoc = (id: string) => {
    update(
      "auditVaultDocs",
      customDocs.filter((d) => d.id !== id),
    );
    toast.info("Catatan arsip manual dihapus dari brankas.");
  };

  const handleDownloadManifest = () => {
    const manifestPayload = {
      generatedAt: new Date().toISOString(),
      standard: "DJBC Export Audit Dossier · EksporFlow MVP",
      shipmentReference: shipment.reference || "Draft",
      exporter: shipment.exporter,
      buyer: shipment.buyer,
      destination: shipment.destination,
      hsCode: shipment.hsCode,
      revision: `v${version}`,
      readinessPercent: vault.readinessPercent,
      folders: vault.folders,
    };
    const blob = new Blob([JSON.stringify(manifestPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DJBC-Audit-Vault-${(shipment.reference || "export").replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Manifest Dossier Audit DJBC Diunduh", {
      description: "File JSON terstruktur siap dilampirkan pada arsip kepabeanan perusahaan.",
    });
  };

  const handlePrintDossier = () => {
    window.print();
  };

  return (
    <div className="module-stack">
      {/* Header Ringkasan Enterprise */}
      <section
        className={`panel panel-padding border-l-4 ${
          isReady ? "border-l-emerald-600" : "border-l-amber-500"
        } flex flex-wrap items-center justify-between gap-4`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="eyebrow">ARSIP DIGITAL &amp; KEPATUHAN DJBC</span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                isReady
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              {isReady ? "Siap Audit" : "Perlu Dilengkapi"}
            </span>
            <span className="mono-code text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
              Revisi v{version}
            </span>
          </div>
          <h2 className="mt-1.5 mb-1 text-lg font-bold text-slate-900">Digital Audit Vault</h2>
          <p className="m-0 text-[13px] text-slate-600">
            Arsip terpusat 5 folder kepabeanan, perizinan ekspor, dan bukti transaksi siap audit DJBC &amp; perbankan.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-3.5">
            <button type="button" className="save-button" onClick={handleDownloadManifest}>
              <Download size={14} /> Ekspor Manifest (.JSON)
            </button>
            <button type="button" className="ghost-button" onClick={handlePrintDossier}>
              <Printer size={14} /> Cetak Indeks
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <div className="w-28">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
              <span>Kelengkapan</span>
              <span className="font-semibold text-slate-700">
                {vault.readyCount}/{vault.totalItems}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  isReady ? "bg-emerald-600" : "bg-amber-500"
                }`}
                style={{ width: `${vault.readinessPercent}%` }}
              />
            </div>
          </div>
          <div className="text-right border-l border-slate-200 pl-4">
            <strong
              className={`block text-2xl font-bold leading-none ${
                isReady ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {vault.readinessPercent}%
            </strong>
            <span className="block mt-1 text-[11px] text-slate-500 font-medium">Siap Audit</span>
          </div>
        </div>
      </section>

      {/* Tab Switcher */}
      <div className="panel panel-padding py-2.5 px-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("folders")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[12.5px] font-semibold transition-all ${
              activeTab === "folders"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FolderArchive size={14} />
            <span>5 Folder Audit DJBC</span>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
              {vault.readyCount}/{vault.totalItems}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("manual")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[12.5px] font-semibold transition-all ${
              activeTab === "manual"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FilePlus2 size={14} />
            <span>Catat Arsip Manual</span>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
              {customDocs.length}
            </span>
          </button>
        </div>
        <span className="text-[12px] text-slate-500">
          {activeTab === "folders"
            ? "Telusuri kelengkapan dokumen per folder kepabeanan"
            : "Tambahkan nomor registrasi PEB, NPE, atau resi bank"}
        </span>
      </div>

      {activeTab === "folders" && (
        <section className="panel panel-padding">
          {/* Filter Folder Cepat (Segmented Bar Interaktif) */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] font-semibold text-slate-500">Filter:</span>
            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setFolderFilter("all")}
                className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
                  folderFilter === "all"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-700 hover:bg-white hover:text-blue-700 hover:shadow-xs"
                }`}
              >
                Semua ({vault.folders.length})
              </button>
              {vault.folders.map((f) => {
                const shortLabel =
                  f.id === "01_pra_transaksi"
                    ? "01 Pra-Transaksi"
                    : f.id === "02_komersial"
                      ? "02 Komersial"
                      : f.id === "03_kepabeanan_lartas"
                        ? "03 Kepabeanan"
                        : f.id === "04_logistik_bl"
                          ? "04 Logistik"
                          : "05 Pembayaran";
                const readyCount = f.items.filter((i) => i.status === "Tersedia").length;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFolderFilter(f.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
                      folderFilter === f.id
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-slate-700 hover:bg-white hover:text-blue-700 hover:shadow-xs"
                    }`}
                  >
                    {shortLabel} ({readyCount}/{f.items.length})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5 w-[38%]">Dokumen &amp; Folder DJBC</th>
                  <th className="py-3 px-5 w-[24%]">Nomor Referensi</th>
                  <th className="py-3 px-5 w-[18%]">Sumber &amp; Tanggal</th>
                  <th className="py-3 px-5 w-[20%] text-right">Status &amp; Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px]">
                {visibleFolders.flatMap((folder) => {
                  const readyInFolder = folder.items.filter((i) => i.status === "Tersedia").length;
                  const folderComplete = readyInFolder === folder.items.length;
                  const targetScreen: ScreenId =
                    folder.id === "01_pra_transaksi"
                      ? "po_intake"
                      : folder.id === "02_komersial"
                        ? "documents"
                        : folder.id === "03_kepabeanan_lartas"
                          ? "compliance"
                          : folder.id === "04_logistik_bl"
                            ? "scrutiny"
                            : "finance";

                  return [
                    <tr key={`hdr-${folder.id}`} className="bg-slate-50/70">
                      <td colSpan={4} className="py-2.5 px-5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {folderComplete ? (
                              <FolderOpen size={14} className="text-emerald-600 shrink-0" />
                            ) : (
                              <FolderArchive size={14} className="text-slate-600 shrink-0" />
                            )}
                            <b className="text-[12.5px] font-semibold text-slate-800">{folder.label}</b>
                            <span className="hidden md:inline text-[11.5px] text-slate-500">
                              — {folder.description}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold whitespace-nowrap ${
                              folderComplete
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {readyInFolder} / {folder.items.length} Lengkap
                          </span>
                        </div>
                      </td>
                    </tr>,
                    ...folder.items.map((item) => {
                      const isCustom = item.source === "Arsip Manual";
                      const available = item.status === "Tersedia";
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-4 px-5 align-middle">
                            <div className="flex items-center gap-2.5">
                              {available ? (
                                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                              ) : (
                                <Clock size={15} className="text-amber-600 shrink-0" />
                              )}
                              <span className="font-semibold text-slate-900">{item.title}</span>
                            </div>
                          </td>
                          <td className="py-4 px-5 align-middle">
                            <span className="mono-code text-[12px] text-slate-700">
                              {item.reference}
                            </span>
                          </td>
                          <td className="py-4 px-5 align-middle">
                            <div className="text-[12px] font-medium text-slate-700 whitespace-nowrap">
                              {item.source}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">
                              {item.timestamp}
                            </div>
                          </td>
                          <td className="py-4 px-5 align-middle text-right">
                            <div className="inline-flex items-center justify-end gap-2.5">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${
                                  available
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-amber-50 text-amber-800 border-amber-200"
                                }`}
                              >
                                {item.status}
                              </span>
                              {!available && !isCustom && (
                                <button
                                  type="button"
                                  className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap"
                                  onClick={() => navigate(targetScreen)}
                                >
                                  Lengkapi →
                                </button>
                              )}
                              {isCustom && (
                                <button
                                  type="button"
                                  className="ghost-button"
                                  style={{ padding: "4px 8px", color: "#dc2626" }}
                                  title="Hapus item arsip manual ini"
                                  onClick={() => handleRemoveCustomDoc(item.id)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    }),
                  ];
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "manual" && (
        <div className="module-stack">
          <section className="panel panel-padding">
            <div className="panel-head">
              <div>
                <span className="eyebrow">INDEKS TAMBAHAN ARSIP KEPABEANAN</span>
                <h3>Catat Nomor Arsip PEB, NPE, Resi Bank, atau Dokumen Pendukung</h3>
              </div>
            </div>

            <form
              onSubmit={handleAddArchiveDoc}
              className="ef-form grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <label className="md:col-span-4 text-[12px] text-slate-600">
                <span className="block font-semibold text-slate-700 mb-1">Folder Audit Tujuan</span>
                <select
                  value={selectedFolder}
                  onChange={(e) => setSelectedFolder(e.target.value as AuditVaultFolderId)}
                >
                  {vault.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="md:col-span-4 text-[12px] text-slate-600">
                <span className="block font-semibold text-slate-700 mb-1">Nama Dokumen</span>
                <input
                  type="text"
                  placeholder="Contoh: PEB & NPE Persetujuan Muat DJBC"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                />
              </label>
              <label className="md:col-span-3 text-[12px] text-slate-600">
                <span className="block font-semibold text-slate-700 mb-1">Nomor Referensi</span>
                <input
                  type="text"
                  className="mono-code"
                  placeholder="Contoh: PEB-040300-20260911"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                />
              </label>
              <div className="md:col-span-1 flex justify-end">
                <button type="submit" className="save-button w-full justify-center" style={{ height: 38 }}>
                  <FilePlus2 size={14} /> Simpan
                </button>
              </div>
            </form>
          </section>

          <section className="panel panel-padding">
            <div className="panel-head">
              <div>
                <span className="eyebrow">RIWAYAT CATATAN MANUAL</span>
                <h3>Daftar Dokumen yang Dicatat Manual ({customDocs.length})</h3>
              </div>
            </div>
            {customDocs.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-[12.5px] text-slate-500 bg-slate-50/50">
                Belum ada catatan arsip manual. Gunakan formulir di atas untuk mencatat nomor PEB, NPE, atau resi transfer.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
                {customDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <div className="text-[13px] font-semibold text-slate-900">{doc.title}</div>
                      <div className="text-[11.5px] text-slate-500 mt-0.5">
                        <span className="mono-code text-slate-700">
                          {doc.docNumber || "Tanpa nomor referensi"}
                        </span>{" "}
                        · Folder: {doc.folder} · {doc.addedAt}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ghost-button"
                      style={{ padding: "4px 10px", color: "#dc2626" }}
                      onClick={() => handleRemoveCustomDoc(doc.id)}
                    >
                      <Trash2 size={13} /> Hapus
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
