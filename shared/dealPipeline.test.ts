import { describe, expect, it } from "vitest";
import {
  DEAL_PIPELINE_STAGES,
  advancePipelineStage,
  correspondencePresetToStage,
  derivePipelineStage,
  pipelineStageToShipmentStatus,
  shipmentStatusToPipelineStage,
} from "./dealPipeline";

describe("dealPipeline sync (Korespondensi <-> Logistik <-> Kanban)", () => {
  it("defines 7 sequential export pipeline stages from Perkenalan to Selesai", () => {
    expect(DEAL_PIPELINE_STAGES).toHaveLength(7);
    expect(DEAL_PIPELINE_STAGES[0].id).toBe("inquiry");
    expect(DEAL_PIPELINE_STAGES[0].shortLabelId).toBe("Perkenalan");
    expect(DEAL_PIPELINE_STAGES[6].id).toBe("completed");
  });

  it("maps ShipmentStatus bidirectionally while preserving granular logistics statuses", () => {
    expect(shipmentStatusToPipelineStage("Draft")).toBe("inquiry");
    expect(shipmentStatusToPipelineStage("Quotation")).toBe("quotation");
    expect(shipmentStatusToPipelineStage("Confirmed")).toBe("contract");
    expect(shipmentStatusToPipelineStage("Stuffing")).toBe("production");
    expect(shipmentStatusToPipelineStage("In Transit")).toBe("shipping");
    expect(shipmentStatusToPipelineStage("Completed")).toBe("completed");

    // Mempertahankan status granular saat masih berada di grup Logistik
    expect(pipelineStageToShipmentStatus("production", "Booked")).toBe("Booked");
    expect(pipelineStageToShipmentStatus("production", "Stuffing")).toBe("Stuffing");
    expect(pipelineStageToShipmentStatus("production", "Confirmed")).toBe("Ready to Ship");
    expect(pipelineStageToShipmentStatus("shipping", "Departed")).toBe("Departed");
    expect(pipelineStageToShipmentStatus("contract", "Quotation")).toBe("Confirmed");
  });

  it("advances pipeline stage forward when sending correspondence without regressing", () => {
    expect(correspondencePresetToStage("inquiry")).toBe("inquiry");
    expect(correspondencePresetToStage("quotation")).toBe("quotation");
    expect(correspondencePresetToStage("negotiation")).toBe("negotiation");
    expect(correspondencePresetToStage("pi_dp_billing")).toBe("contract");
    expect(correspondencePresetToStage("tt_scanned_copy")).toBe("shipping");

    expect(advancePipelineStage("inquiry", "quotation")).toBe("quotation");
    expect(advancePipelineStage("production", "quotation")).toBe("production");
    expect(derivePipelineStage({ shipmentStatus: "Confirmed", pipelineStage: "negotiation" })).toBe("negotiation");
    expect(derivePipelineStage({ shipmentStatus: "In Transit" })).toBe("shipping");
  });
});
