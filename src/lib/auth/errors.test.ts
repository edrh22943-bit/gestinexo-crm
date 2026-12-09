import { describe, expect, it } from "vitest";
import { toUserFacingAuthError } from "./errors";

describe("toUserFacingAuthError", () => {
  it("maps undici fetch failed to actionable Spanish", () => {
    const msg = toUserFacingAuthError(new Error("fetch failed"));
    expect(msg).toMatch(/No se pudo conectar con Supabase/);
    expect(msg).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(msg).not.toBe("fetch failed");
  });

  it("maps Failed to fetch / ENOTFOUND", () => {
    expect(toUserFacingAuthError("Failed to fetch")).toMatch(/conectar/);
    expect(toUserFacingAuthError(new Error("getaddrinfo ENOTFOUND xyz"))).toMatch(
      /conectar/,
    );
  });

  it("maps missing env with variable name", () => {
    const msg = toUserFacingAuthError(
      new Error("Missing required environment variable: SUPABASE_SERVICE_ROLE_KEY"),
    );
    expect(msg).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(msg).toMatch(/\.env\.local/);
  });

  it("maps invalid API key", () => {
    expect(toUserFacingAuthError("Invalid API key")).toMatch(/clave de Supabase/);
  });

  it("passes through short Auth API messages", () => {
    expect(toUserFacingAuthError("User already registered")).toBe(
      "User already registered",
    );
  });
});
