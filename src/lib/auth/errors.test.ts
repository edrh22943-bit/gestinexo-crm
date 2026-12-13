import { describe, expect, it } from "vitest";
import { formatRegisterError, toUserFacingAuthError } from "./errors";

describe("toUserFacingAuthError / formatRegisterError", () => {
  it("maps undici fetch failed on Auth to actionable Spanish", () => {
    const msg = toUserFacingAuthError(new Error("fetch failed"));
    expect(msg).toMatch(/^Auth:/);
    expect(msg).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(msg).not.toBe("fetch failed");
  });

  it("maps bootstrap network errors differently from Auth", () => {
    const msg = formatRegisterError("bootstrap", new Error("fetch failed"));
    expect(msg).toMatch(/^Bootstrap:/);
    expect(msg).toMatch(/SERVICE_ROLE|SECRET_KEY|bootstrap_new_tenant/i);
  });

  it("surfaces typo ref length errors as Configuración", () => {
    const msg = formatRegisterError(
      "env",
      new Error(
        'Suspicious Supabase project ref "zmjszyfxcdoxdmvtwh" (length 19). Hosted refs are usually 20 characters. Tienes https://zmjszyfxcdoxdmvtwh.supabase.co / esperado típico https://zmjszyfxitcdoxdmvtwh.supabase.co. Las letras finales del ref suelen ser vtwh (no vthw).',
      ),
    );
    expect(msg).toMatch(/^Configuración:/);
    expect(msg).toMatch(/Suspicious Supabase project ref/);
    expect(msg).toMatch(/esperado típico/);
  });

  it("surfaces 20-char ending-swap typo as Configuración", () => {
    const msg = formatRegisterError(
      "env",
      new Error(
        'Typo known in Supabase project ref "zmjszyfxitcdoxdmvthw". Tienes https://zmjszyfxitcdoxdmvthw.supabase.co / esperado típico https://zmjszyfxitcdoxdmvtwh.supabase.co. Las letras finales del ref suelen ser vtwh (no vthw).',
      ),
    );
    expect(msg).toMatch(/^Configuración:/);
    expect(msg).toMatch(/vtwh \(no vthw\)/);
  });

  it("maps real Auth ENOTFOUND/network to Auth guidance (not hard DNS block)", () => {
    const msg = formatRegisterError(
      "auth",
      new Error("getaddrinfo ENOTFOUND zmjszyfxitcdoxdmvtwh.supabase.co"),
    );
    expect(msg).toMatch(/^Auth:/);
    expect(msg).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("never paints legacy DNS failed copy as Configuración error", () => {
    const msg = formatRegisterError(
      "env",
      new Error(
        "DNS failed for zmjszyfxitcdoxdmvtwh.supabase.co (ref zmjszyfxitcdoxdmvtwh) [ENOTFOUND]. Open the Project URL in a browser and fix typos in NEXT_PUBLIC_SUPABASE_URL.",
      ),
    );
    expect(msg).toMatch(/^Auth:/);
    expect(msg).not.toMatch(/^Configuración:/);
    expect(msg).not.toMatch(/DNS failed/);
  });

  it("maps missing env with variable name", () => {
    const msg = formatRegisterError(
      "bootstrap",
      new Error("Missing required environment variable: SUPABASE_SERVICE_ROLE_KEY"),
    );
    expect(msg).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(msg).toMatch(/\.env\.local/);
  });

  it("maps missing RPC / schema cache to migration hint", () => {
    const msg = formatRegisterError(
      "bootstrap",
      new Error("Could not find the function public.bootstrap_new_tenant"),
    );
    expect(msg).toMatch(/20261209070000_bootstrap_new_tenant/);
  });

  it("maps RLS / forbidden role", () => {
    expect(
      formatRegisterError(
        "bootstrap",
        new Error("new row violates row-level security policy"),
      ),
    ).toMatch(/RLS|permisos/);
  });

  it("maps already registered", () => {
    expect(
      formatRegisterError("auth", "User already registered"),
    ).toMatch(/ya está registrado/);
  });

  it("prefixes short Auth API messages", () => {
    expect(formatRegisterError("auth", "Something odd")).toBe(
      "Auth: Something odd",
    );
  });
});
