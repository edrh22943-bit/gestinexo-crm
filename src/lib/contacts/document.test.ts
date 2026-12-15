import { describe, expect, it } from "vitest";
import {
  DOCUMENT_PLACEHOLDER_REJECT,
  normalizeDocumentNumber,
  requireDocumentForShalom,
} from "./document";

describe("normalizeDocumentNumber", () => {
  it("permite vacío → null", () => {
    expect(normalizeDocumentNumber("")).toEqual({ ok: true, document: null });
    expect(normalizeDocumentNumber("   ")).toEqual({
      ok: true,
      document: null,
    });
    expect(normalizeDocumentNumber(null)).toEqual({
      ok: true,
      document: null,
    });
  });

  it("acepta DNI de 8 dígitos", () => {
    expect(normalizeDocumentNumber("12345678")).toEqual({
      ok: true,
      document: "12345678",
    });
  });

  it("rechaza DNI con cantidad incorrecta de dígitos", () => {
    expect(normalizeDocumentNumber("1234567")).toMatchObject({ ok: false });
    expect(normalizeDocumentNumber("123456789")).toMatchObject({ ok: false });
  });

  it("acepta CE/pasaporte 8–12 alfanum y normaliza a mayúsculas", () => {
    expect(normalizeDocumentNumber("ab123456")).toEqual({
      ok: true,
      document: "AB123456",
    });
    expect(normalizeDocumentNumber("PASSPORT12AB")).toEqual({
      ok: true,
      document: "PASSPORT12AB",
    });
  });

  it("rechaza texto demasiado corto o con símbolos", () => {
    expect(normalizeDocumentNumber("AB12")).toMatchObject({ ok: false });
    expect(normalizeDocumentNumber("1234-5678")).toMatchObject({ ok: false });
  });
});

describe("requireDocumentForShalom", () => {
  it("exige documento", () => {
    const result = requireDocumentForShalom("");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/Falta DNI/i);
  });

  it("rechaza placeholder 00000000", () => {
    const result = requireDocumentForShalom(DOCUMENT_PLACEHOLDER_REJECT);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/00000000/);
  });

  it("acepta DNI válido", () => {
    expect(requireDocumentForShalom("87654321")).toEqual({
      ok: true,
      document: "87654321",
    });
  });
});
