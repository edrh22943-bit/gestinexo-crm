import { describe, expect, it } from "vitest";
import { coerceLeadAmount } from "@/lib/leads/amount";
import {
  closedStageIds,
  computePipelineMetrics,
  isClosedStageName,
  isOpenStageName,
} from "./stages";

describe("isClosedStageName", () => {
  it("treats Ganado/Perdido as closed (case-insensitive)", () => {
    expect(isClosedStageName("Ganado")).toBe(true);
    expect(isClosedStageName("perdido")).toBe(true);
    expect(isClosedStageName("  GANADO ")).toBe(true);
  });

  it("treats pipeline seed open stages as open", () => {
    expect(isOpenStageName("Nuevo")).toBe(true);
    expect(isOpenStageName("Contactado")).toBe(true);
    expect(isOpenStageName("Negociación")).toBe(true);
  });
});

describe("computePipelineMetrics", () => {
  const stages = [
    { id: "s1", name: "Nuevo" },
    { id: "s2", name: "Ganado" },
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
