import { describe, expect, it } from "vitest";
import {
  computeBalanceDue,
  formatLeadPaymentReview,
  formatPaymentStatus,
  leadProofPresent,
  parseDepositAmount,
  parsePaymentProofUrl,
  parsePaymentStatus,
} from "./payment";
import { buildLeadInsert, buildLeadUpdate } from "./payload";

const scopeA = { organizationId: "org_a", businessId: "biz_a" };

describe("parsePaymentStatus", () => {
  it("accepts Yape statuses", () => {
    expect(parsePaymentStatus("adelanto_ok")).toEqual({
      ok: true,
      status: "adelanto_ok",
    });
    expect(parsePaymentStatus("")).toEqual({ ok: true, status: null });
  });

  it("rejects unknown status", () => {
    expect(parsePaymentStatus("pagado_parcial").ok).toBe(false);
  });
});

describe("computeBalanceDue", () => {
  it("subtracts deposit from total", () => {
    expect(computeBalanceDue(100, 20)).toBe(80);
    expect(computeBalanceDue("150.5", "20")).toBe(130.5);
  });

  it("returns null when total is missing", () => {
    expect(computeBalanceDue(null, 20)).toBeNull();
  });

  it("treats missing deposit as 0", () => {
    expect(computeBalanceDue(100, null)).toBe(100);
  });
});

describe("parseDepositAmount / proof url", () => {
  it("parses adelanto like amount", () => {
    expect(parseDepositAmount("20")).toEqual({ ok: true, amount: 20 });
    expect(parseDepositAmount("").ok).toBe(true);
  });

  it("accepts proof url text", () => {
    expect(parsePaymentProofUrl("https://example.com/yape.png")).toEqual({
      ok: true,
      url: "https://example.com/yape.png",
    });
    expect(parsePaymentProofUrl("").ok).toBe(true);
  });
});

describe("formatPaymentStatus", () => {
  it("labels in Spanish", () => {
    expect(formatPaymentStatus("pendiente_adelanto")).toBe(
      "Pendiente adelanto",
    );
    expect(formatPaymentStatus(null)).toBe("—");
  });
});

describe("formatLeadPaymentReview", () => {
  it("con pantallazo sigue en revisión y no dice Adelanto OK", () => {
    expect(formatLeadPaymentReview("pendiente_adelanto", true)).toBe(
      "Pantallazo en revisión",
    );
    expect(formatLeadPaymentReview("pendiente_adelanto", true)).not.toBe(
      "Adelanto OK",
    );
    expect(formatLeadPaymentReview("adelanto_ok", true)).toBe("Adelanto OK");
    expect(
      leadProofPresent({
        payment_proof_path: "org/biz/whatsapp/c/p.jpg",
        payment_proof_url: null,
      }),
    ).toBe(true);
  });
});

describe("buildLeadInsert payment fields", () => {
  it("stamps deposit, status, proof and shalom optionals", () => {
    const result = buildLeadInsert(scopeA, {
      title: "Lentes polarizados",
      contactId: "c1",
      pipelineId: "p1",
      stageId: "s1",
      amount: "120",
      depositAmount: "20",
      paymentStatus: "adelanto_ok",
      paymentProofUrl: "https://wa.me/proof",
      shalomGuide: "G-1",
      shalomKey: "clave",
      shalomTracking: "TRK",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.deposit_amount).toBe(20);
    expect(result.payload.payment_status).toBe("adelanto_ok");
    expect(result.payload.payment_proof_url).toBe("https://wa.me/proof");
    expect(result.payload.shalom_guide).toBe("G-1");
    expect(result.payload.shalom_key).toBe("clave");
    expect(result.payload.shalom_tracking).toBe("TRK");
  });

  it("defaults payment_status to pendiente_adelanto", () => {
    const result = buildLeadInsert(scopeA, {
      title: "Sin pago",
      contactId: "c1",
      pipelineId: "p1",
      stageId: "s1",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.payment_status).toBe("pendiente_adelanto");
  });
});

describe("buildLeadUpdate payment", () => {
  it("updates payment fields without tenant columns", () => {
    const result = buildLeadUpdate({
      title: "Deal",
      contactId: "c1",
      pipelineId: "p1",
      stageId: "s1",
      amount: "200",
      depositAmount: "20",
      paymentStatus: "saldo_pendiente",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.payment_status).toBe("saldo_pendiente");
    expect(result.payload).not.toHaveProperty("organization_id");
  });
});
