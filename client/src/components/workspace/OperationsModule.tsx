import type { ScreenId } from "@shared/risk";
import type { Shipment, ShipmentStatus } from "@shared/shipment";
import {
  derivePipelineStage,
  getDealStageMeta,
  shipmentStatusToPipelineStage,
} from "@shared/dealPipeline";
import {
  ArrowUpRight,
  Check,
  FileDown,
  FileText,
  LayoutGrid,
  Mail,
  ShieldAlert,
  Truck,
  UploadCloud,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Field, StatusPill } from "./Primitives";

const SHIPMENT_STATUSES: ShipmentStatus[] = [
  "Draft",
  "Quotation",
  "Confirmed",
  "Ready to Ship",
  "Booked",
  "Stuffing",
  "Departed",
  "In Transit",
  "Completed",
];

function OpsCheck({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="ops-check">
      <span className={`check-circle ${ok ? "done" : ""}`}>{ok && <Check size={13} />}</span>
      <b>{label}</b>
      <StatusPill tone={ok ? "green" : "amber"}>{ok ? "Lengkap" : "Belum lengkap"}</StatusPill>
    </div>
  );
}

export function OperationsModule({
  shipment,
  update,
  navigate,
}: {
  shipment: Shipment;
  update: <K extends keyof Shipment>(key: K, value: Shipment[K]) => void;
  navigate: (screen: ScreenId) => void;
}) {
  const currentIndex = SHIPMENT_STATUSES.indexOf(shipment.shipmentStatus);
  const currentPipelineMeta = getDealStageMeta(derivePipelineStage(shipment));

  const handleSelectShipmentStatus = (status: ShipmentStatus) => {
    const nextStage = shipmentStatusToPipelineStage(status);
    update("shipmentStatus", status);
    update("pipelineStage", nextStage);
    const meta = getDealStageMeta(nextStage);
    toast.success(`Status pengiriman: ${status}`, {
      description: `Tersinkronisasi ke tahap ${meta.step}. ${meta.shortLabelId} pada Korespondensi & Kanban Pipeline.`,
    });
  };

  const openKanbanPipeline = () => {
    try {
      window.sessionStorage.setItem("eksporflow:open-transactions-tab", "kanban");
    } catch {
      // ignore
    }
    navigate("transactions");
  };

  const addAttachment = (file?: File) => {
    if (!file) return;
    if (!shipment.attachments.includes(file.name)) {
      update("attachments", [...shipment.attachments, file.name]);
      toast.success("Lampiran dicatat ke transaksi", {
        description: `${file.name} ditambahkan ke daftar bukti ${shipment.reference}.`,
      });
    }
  };

  const removeAttachment = (name: string) => {
    update(
      "attachments",
      shipment.attachments.filter((attachment) => attachment !== name),
    );
  };

  return (
    <div className="module-stack">
      <section className="panel panel-padding">
        <div className="panel-head">
          <div>
            <span className="eyebrow">
              KONTROL PENGIRIMAN · TAHAP PIPELINE {currentPipelineMeta.step}/7 ({currentPipelineMeta.shortLabelId.toUpperCase()})
            </span>
            <h2 className="ops-title">
              {shipment.reference} · {shipment.buyer || "Buyer belum diisi"}
            </h2>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="buyer-secondary-btn"
              style={{ height: 30, padding: "0 10px", fontSize: 11.5 }}
              onClick={() => navigate("buyer_outbox")}
            >
              <Mail size={12.5} />
              <span>Korespondensi</span>
            </button>
            <button
              type="button"
              className="buyer-secondary-btn"
              style={{ height: 30, padding: "0 10px", fontSize: 11.5 }}
              onClick={openKanbanPipeline}
            >
              <LayoutGrid size={12.5} />
              <span>Kanban Pipeline</span>
            </button>
            <StatusPill tone={shipment.shipmentStatus === "Completed" ? "green" : "amber"}>
              {shipment.shipmentStatus}
            </StatusPill>
          </div>
        </div>
        <div className="status-track">
          {SHIPMENT_STATUSES.map((status, index) => (
            <button
              type="button"
              key={status}
              className={`status-step ${index <= currentIndex ? "done" : ""} ${status === shipment.shipmentStatus ? "current" : ""}`}
              onClick={() => handleSelectShipmentStatus(status)}
            >
              <span>{index + 1}</span>
              <small>{status}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="content-grid two-thirds">
        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">REFERENSI PENGAPALAN</span>
              <h3>Nomor Booking, Kontainer &amp; Pelabuhan</h3>
            </div>
            <StatusPill tone="blue">
              <Truck size={11} /> 1 Transaksi
            </StatusPill>
          </div>
          <div className="form-grid two">
            <Field
              label="Nomor PO Buyer"
              value={shipment.poNumber}
              onChange={(value) => update("poNumber", value)}
            />
            <Field
              label="Nomor Booking Kapal"
              value={shipment.bookingNumber}
              onChange={(value) => update("bookingNumber", value)}
            />
            <Field
              label="Nomor Kontainer"
              value={shipment.containerNumber}
              onChange={(value) => update("containerNumber", value)}
            />
            <Field
              label="Nomor Segel (Seal)"
              value={shipment.sealNumber}
              onChange={(value) => update("sealNumber", value)}
            />
            <Field
              label="Pelabuhan / Titik Serah (Incoterm)"
              value={shipment.namedPlace}
              onChange={(value) => update("namedPlace", value)}
            />
            <Field
              label="Pelabuhan Tujuan Akhir"
              value={shipment.destination}
              onChange={(value) => update("destination", value)}
            />
          </div>
        </section>

        <section className="panel panel-padding">
          <div className="panel-head">
            <div>
              <span className="eyebrow">ARSIP DOKUMEN</span>
              <h3>Lampiran &amp; Bukti Pengiriman</h3>
            </div>
            <label className="upload-button">
              <UploadCloud size={15} /> Unggah Berkas
              <input
                type="file"
                onChange={(event) => {
                  addAttachment(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </div>
          <div className="attachment-list">
            {shipment.attachments.length ? (
              shipment.attachments.map((attachment) => (
                <div className="attachment-row" key={attachment}>
                  <FileText size={15} />
                  <span>
                    {attachment}
                    <small>{shipment.reference}</small>
                  </span>
                  <button
                    type="button"
                    aria-label={`Hapus ${attachment}`}
                    onClick={() => removeAttachment(attachment)}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-attachment">
                <FileDown size={17} /> Belum ada berkas lampiran yang diunggah.
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="panel panel-padding">
        <div className="panel-head">
          <div>
            <span className="eyebrow">DAFTAR PERIKSA SERAH TERIMA</span>
            <h3>Checklist Kelengkapan Sebelum Berangkat</h3>
          </div>
        </div>
        <div className="ops-checks">
          <OpsCheck
            label="PO buyer & syarat pembayaran"
            ok={Boolean(shipment.poNumber.trim() && shipment.paymentTerms.trim())}
          />
          <OpsCheck
            label="Harga jual & Incoterm ditetapkan"
            ok={Boolean(shipment.incoterm && shipment.unitPrice > 0)}
          />
          <OpsCheck
            label="Packing List & dokumen komersial"
            ok={Boolean(shipment.product.trim() && shipment.quantity > 0)}
          />
          <OpsCheck
            label="Nomor booking, kontainer & segel"
            ok={Boolean(
              shipment.bookingNumber.trim() &&
                shipment.containerNumber.trim() &&
                shipment.sealNumber.trim(),
            )}
          />
        </div>
        <div className="row-actions" style={{ marginTop: 16 }}>
          <button type="button" className="ghost-button" onClick={() => navigate("documents")}>
            <FileText size={14} /> Periksa Draf B/L &amp; Invoice
          </button>
          <button type="button" className="save-button" onClick={() => navigate("risk")}>
            <ShieldAlert size={14} /> Lanjut ke Risk Center <ArrowUpRight size={14} />
          </button>
          <button type="button" className="ghost-button" onClick={() => navigate("finance")}>
            <Wallet size={14} /> Lihat Tagihan Keuangan
          </button>
        </div>
      </section>
    </div>
  );
}
