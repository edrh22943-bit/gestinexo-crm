import { describe, expect, it } from "vitest";
import { buildStageInsert, buildStageUpdate } from "./payload";

const scopeA = { organizationId: "org_a", businessId: "biz_a" };

describe("buildStageInsert", () => {
  it("stamps tenant ids from membership", () => {
    const result = buildStageInsert(scopeA, {
      pipelineId: "p1",
      name: " Propuesta ",
      position: 3,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload).toEqual({
      organization_id: "org_a",
      business_id: "biz_a",
      pipeline_id: "p1",
      name: "Propuesta",
      position: 3,
    });
  });

  it("rejects empty name", () => {
    const result = buildStageInsert(scopeA, {
      pipelineId: "p1",
      name: "   ",
    });
    expect(result.ok).toBe(false);
  });
});

describe("buildStageUpdate", () => {
  it("does not include tenant columns", () => {
    const result = buildStageUpdate({ name: "Seguimiento", position: 2 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload).toEqual({ name: "Seguimiento", position: 2 });
    expect(result.payload).not.toHaveProperty("organization_id");
  });
});
