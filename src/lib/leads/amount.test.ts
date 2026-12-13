import { describe, expect, it } from "vitest";
import {
  coerceLeadAmount,
  formatLeadAmount,
  formatMoneyPEN,
  parseAmount,
} from "./amount";
import { buildLeadInsert, buildLeadUpdate } from "./payload";

const scopeA = { organizationId: "org_a", businessId: "biz_a" };

describe("parseAmount", () => {
  it("persists demo case 450 from form string as decimal (not cents)", () => {
    const result = parseAmount("450");
    expect(result).toEqual({ ok: true, amount: 450 });
  });

  it("accepts number input and rounds to 2 decimals", () => {
    expect(parseAmount(100.5)).toEqual({ ok: true, amount: 100.5 });
    expect(parseAmount(10.999)).toEqual({ ok: true, amount: 11 });
  });

  it("treats empty / whitespace / null as null (optional monto)", () => {
    expect(parseAmount("")).toEqual({ ok: true, amount: null });
    expect(parseAmount("   ")).toEqual({ ok: true, amount: null });
    expect(parseAmount(null)).toEqual({ ok: true, amount: null });
    expect(parseAmount(undefined)).toEqual({ ok: true, amount: null });
  });

  it("parses es-PE decimal comma and thousand separators", () => {
    expect(parseAmount("450,5")).toEqual({ ok: true, amount: 450.5 });
    expect(parseAmount("1.234,56")).toEqual({ ok: true, amount: 1234.56 });
  });

  it("rejects negatives and non-numeric strings", () => {
    expect(parseAmount("-1").ok).toBe(false);
    expect(parseAmount("abc").ok).toBe(false);
  });
});

describe("formatLeadAmount / coerceLeadAmount (list UI)", () => {
  it("formats 450 from number and from PostgREST numeric string", () => {
    expect(formatLeadAmount(450)).toBe("450");
    expect(formatLeadAmount("450")).toBe("450");
    expect(formatLeadAmount("450.00")).toBe("450");
  });

  it("shows em dash for null / empty / invalid", () => {
    expect(formatLeadAmount(null)).toBe("—");
    expect(formatLeadAmount(undefined)).toBe("—");
    expect(formatLeadAmount("")).toBe("—");
    expect(formatLeadAmount("nope")).toBe("—");
  });

  it("coerces DB string numerics to number | null", () => {
    expect(coerceLeadAmount("450.00")).toBe(450);
    expect(coerceLeadAmount(null)).toBe(null);
  });
});

describe("formatMoneyPEN", () => {
  it("formats pipeline totals in PEN", () => {
    expect(formatMoneyPEN(1500)).toMatch(/S\/\s*1[,.\s]?500/);
    expect(formatMoneyPEN(null)).toMatch(/S\/\s*0/);
  });
});

describe("buildLeadInsert amount persistence", () => {
  it("includes amount 450 in insert payload from form string", () => {
    const result = buildLeadInsert(scopeA, {
      title: "Oportunidad demo",
      contactId: "c1",
      pipelineId: "p1",
      stageId: "s1",
      amount: "450",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.amount).toBe(450);
  });

  it("keeps amount null when omitted", () => {
    const result = buildLeadInsert(scopeA, {
      title: "Sin monto",
      contactId: "c1",
      pipelineId: "p1",
      stageId: "s1",
      amount: "",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.amount).toBeNull();
  });
});

describe("buildLeadUpdate amount", () => {
  it("updates amount from string 450", () => {
    const result = buildLeadUpdate({
      title: "Deal",
      contactId: "c1",
      pipelineId: "p1",
      stageId: "s1",
      amount: "450",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.amount).toBe(450);
  });
});
