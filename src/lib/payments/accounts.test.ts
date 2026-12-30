import { describe, expect, it } from "vitest";
import {
  detectPaymentMethod,
  formatPaymentAccountReply,
  isPaymentAccountReady,
  missingPaymentAccountInternalNote,
  parsePaymentAccountForm,
} from "./accounts";

describe("detectPaymentMethod", () => {
  it("reconoce Yape, BCP y Banco de la Nación", () => {
    expect(detectPaymentMethod("Yape")).toBe("yape");
    expect(detectPaymentMethod("por BCP")).toBe("bcp");
    expect(detectPaymentMethod("Banco de la Nación")).toBe("banco_nacion");
    expect(detectPaymentMethod("banco nacion")).toBe("banco_nacion");
  });

  it("no toma un banco genérico como medio", () => {
    expect(detectPaymentMethod("puedo pagar en el banco?")).toBeNull();
  });
});

describe("parsePaymentAccountForm", () => {
  it("deja vacío un medio sin datos y no inventa números", () => {
    const parsed = parsePaymentAccountForm({
      method: "yape",
      holderName: "  ",
      accountNumber: "",
      cci: "",
    });
    expect(parsed).toEqual({
      ok: true,
      value: {
        method: "yape",
        holderName: null,
        accountNumber: null,
        cci: null,
      },
    });
  });

  it("exige nombre y número para guardar", () => {
    const parsed = parsePaymentAccountForm({
      method: "bcp",
      holderName: "Titular de prueba",
      accountNumber: "",
      cci: "",
    });
    expect(parsed.ok).toBe(false);
  });

  it("guarda un medio completo con datos de prueba", () => {
    const parsed = parsePaymentAccountForm({
      method: "yape",
      holderName: "Titular de prueba",
      accountNumber: "900000001",
      cci: "no-usar",
    });
    expect(parsed).toEqual({
      ok: true,
      value: {
        method: "yape",
        holderName: "Titular de prueba",
        accountNumber: "900000001",
        cci: null,
      },
    });
    expect(
      isPaymentAccountReady(parsed.ok ? parsed.value : null),
    ).toBe(true);
  });
});

describe("formatPaymentAccountReply", () => {
  it("arma el texto solo con lo guardado", () => {
    const body = formatPaymentAccountReply({
      depositSoles: "20",
      account: {
        method: "bcp",
        holderName: "Titular de prueba",
        accountNumber: "19100000000000",
        cci: "00219100000000000000",
      },
    });
    expect(body).toMatch(/BCP/);
    expect(body).toMatch(/Titular de prueba/);
    expect(body).toMatch(/19100000000000/);
    expect(body).toMatch(/pantallazo/i);
  });

  it("el aviso interno no incluye números", () => {
    const note = missingPaymentAccountInternalNote("yape");
    expect(note).toMatch(/Chat interno/i);
    expect(note).toMatch(/Yape/);
    expect(note).not.toMatch(/\d{6,}/);
  });
});
