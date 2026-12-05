import type { Shipment, ShipmentStatus } from "./shipment";

export type DealPipelineStageId =
  | "inquiry"
  | "quotation"
  | "negotiation"
  | "contract"
  | "production"
  | "shipping"
  | "completed";

export interface DealPipelineStageMeta {
  id: DealPipelineStageId;
  step: number;
  shortLabelId: string;
  shortLabelEn: string;
  kanbanTitleId: string;
  kanbanTitleEn: string;
  defaultShipmentStatus: ShipmentStatus;
  suggestedPreset?:
    | "inquiry"
    | "quotation"
    | "negotiation"
    | "pi_dp_billing"
    | "sc_review"
    | "tt_scanned_copy";
}

export const DEAL_PIPELINE_STAGES: DealPipelineStageMeta[] = [
  {
    id: "inquiry",
    step: 1,
    shortLabelId: "Perkenalan",
    shortLabelEn: "Intro",
    kanbanTitleId: "1. Perkenalan & Inquiry",
    kanbanTitleEn: "1. Intro & Inquiry",
    defaultShipmentStatus: "Draft",
    suggestedPreset: "inquiry",
  },
  {
    id: "quotation",
    step: 2,
    shortLabelId: "Penawaran",
    shortLabelEn: "Quotation",
    kanbanTitleId: "2. Penawaran (Quotation)",
    kanbanTitleEn: "2. Quotation",
    defaultShipmentStatus: "Quotation",
    suggestedPreset: "quotation",
  },
  {
    id: "negotiation",
    step: 3,
    shortLabelId: "Negosiasi",
    shortLabelEn: "Negotiation",
    kanbanTitleId: "3. Negosiasi & Sampel",
    kanbanTitleEn: "3. Negotiation & Sample",
    defaultShipmentStatus: "Quotation",
    suggestedPreset: "negotiation",
  },
  {
    id: "contract",
    step: 4,
    shortLabelId: "Deal · Kontrak & DP",
    shortLabelEn: "Deal · SC & DP",
    kanbanTitleId: "4. Kontrak & DP Terbit",
    kanbanTitleEn: "4. Contract & DP Issued",
    defaultShipmentStatus: "Confirmed",
    suggestedPreset: "pi_dp_billing",
  },
  {
    id: "production",
    step: 5,
    shortLabelId: "Logistik & Muat",
    shortLabelEn: "Logistics",
    kanbanTitleId: "5. Produksi & Stuffing",
    kanbanTitleEn: "5. Production & Stuffing",
    defaultShipmentStatus: "Ready to Ship",
  },
  {
    id: "shipping",
    step: 6,
    shortLabelId: "Berlayar & T/T",
    shortLabelEn: "Sailing & T/T",
    kanbanTitleId: "6. Kapal Berlayar (In Transit)",
    kanbanTitleEn: "6. Vessel Sailing (In Transit)",
    defaultShipmentStatus: "In Transit",
    suggestedPreset: "tt_scanned_copy",
  },
  {
    id: "completed",
    step: 7,
    shortLabelId: "Selesai",
    shortLabelEn: "Completed",
    kanbanTitleId: "7. Selesai & Diterima Buyer",
    kanbanTitleEn: "7. Completed & Delivered",
    defaultShipmentStatus: "Completed",
  },
];

export const DEAL_STAGE_ORDER: DealPipelineStageId[] = DEAL_PIPELINE_STAGES.map((s) => s.id);

export function getDealStageIndex(stage: DealPipelineStageId): number {
  const idx = DEAL_STAGE_ORDER.indexOf(stage);
  return idx >= 0 ? idx : 0;
}

export function getDealStageMeta(stage: DealPipelineStageId): DealPipelineStageMeta {
  return DEAL_PIPELINE_STAGES.find((s) => s.id === stage) || DEAL_PIPELINE_STAGES[0];
}

export function shipmentStatusToPipelineStage(status?: ShipmentStatus): DealPipelineStageId {
  switch (status) {
    case "Draft":
      return "inquiry";
    case "Quotation":
      return "quotation";
    case "Confirmed":
      return "contract";
    case "Ready to Ship":
    case "Booked":
    case "Stuffing":
      return "production";
    case "Departed":
    case "In Transit":
      return "shipping";
    case "Completed":
      return "completed";
    default:
      return "inquiry";
  }
}

export function derivePipelineStage(
  shipment: Pick<Shipment, "pipelineStage" | "shipmentStatus">,
): DealPipelineStageId {
  if (shipment.pipelineStage && DEAL_STAGE_ORDER.includes(shipment.pipelineStage)) {
    return shipment.pipelineStage;
  }
  return shipmentStatusToPipelineStage(shipment.shipmentStatus);
}

/**
 * Mengonversi tahap pipeline ke ShipmentStatus pada menu Logistik & Pengiriman
 * sambil mempertahankan status granular (mis. Booked/Stuffing/Departed) jika masih di grup yang sama.
 */
export function pipelineStageToShipmentStatus(
  stage: DealPipelineStageId,
  currentStatus?: ShipmentStatus,
): ShipmentStatus {
  if (stage === "production" && (currentStatus === "Ready to Ship" || currentStatus === "Booked" || currentStatus === "Stuffing")) {
    return currentStatus;
  }
  if (stage === "shipping" && (currentStatus === "Departed" || currentStatus === "In Transit")) {
    return currentStatus;
  }
  return getDealStageMeta(stage).defaultShipmentStatus;
}

/**
 * Menentukan tahap minimum yang dicapai ketika eksportir mengirim surat korespondensi tertentu.
 */
export function correspondencePresetToStage(
  presetId: string,
): DealPipelineStageId {
  switch (presetId) {
    case "inquiry":
      return "inquiry";
    case "quotation":
      return "quotation";
    case "negotiation":
    case "pre_tx_followup":
      return "negotiation";
    case "sc_review":
    case "pi_dp_billing":
      return "contract";
    case "tt_scanned_copy":
      return "shipping";
    default:
      return "inquiry";
  }
}

/**
 * Memajukan tahap deal (tidak pernah memundurkan tahap yang sudah lebih jauh).
 */
export function advancePipelineStage(
  current: DealPipelineStageId,
  candidate: DealPipelineStageId,
): DealPipelineStageId {
  return getDealStageIndex(candidate) > getDealStageIndex(current) ? candidate : current;
}
