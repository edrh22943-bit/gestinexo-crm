import { describe, expect, it } from "vitest";
import { coerceLeadAmount } from "@/lib/leads/amount";
import {
  closedStageIds,
  computePipelineMetrics,
  isClosedStageName,
  isOpenStageName,
} from "./stages";
import { YAPE_DEFAULT_STAGE_NAMES } from "./yape-stages";

describe("isClosedStageName", () => {
  it("treats Entregado/Ganado/Perdido as closed (case-insensitive)", () => {
    expect(isClosedStageName("Entregado")).toBe(true);
    expect(isClosedStageName("Ganado")).toBe(true);
    expect(isClosedStageName("perdido")).toBe(true);
    expect(isClosedStageName("  ENTREGADO ")).toBe(true);
  });

  it("treats Yape open stages as open", () => {
    expect(isOpenStageName("Lead")).toBe(true);
    expect(isOpenStageName("Adelanto pendiente")).toBe(true);
    expect(isOpenStageName("Adelanto OK")).toBe(true);
    expect(isOpenStageName("Enviado Shalom")).toBe(true);
    expect(isOpenStageName("Saldo pendiente")).toBe(true);
  });
});

describe("YAPE_DEFAULT_STAGE_NAMES", () => {
  it("matches the WhatsApp/Yape funnel order", () => {
    expect([...YAPE_DEFAULT_STAGE_NAMES]).toEqual([
      "Lead",
      "Adelanto pendiente",
      "Adelanto OK",
      "Enviado Shalom",
      "Saldo pendiente",
      "Entregado",
    ]);
  });
});

describe("computePipelineMetrics", () => {
  const stages = [
    { id: "s1", name: "Lead" },
    { id: "s2", name: "Entregado" },
    { id: "s3", name: "Perdido" },
  ];

  it("counts open leads and sums their amounts only", () => {
    const metrics = computePipelineMetrics(
      [
        { stage_id: "s1", amount: "100.5" },
        { stage_id: "s1", amount: 50 },
        { stage_id: "s2", amount: 999 },
        { stage_id: "s3", amount: 1 },
      ],
      stages,
      coerceLeadAmount,
    );

    expect(metrics.openLeadCount).toBe(2);
    expect(metrics.pipelineAmount).toBe(150.5);
    expect(metrics.totalLeadCount).toBe(4);
  });

  it("treats unknown stage ids as open", () => {
    const metrics = computePipelineMetrics(
      [{ stage_id: "unknown", amount: 10 }],
      stages,
      coerceLeadAmount,
    );
    expect(metrics.openLeadCount).toBe(1);
    expect(metrics.pipelineAmount).toBe(10);
  });

  it("closedStageIds matches closed names", () => {
    expect([...closedStageIds(stages)].sort()).toEqual(["s2", "s3"]);
  });
});
