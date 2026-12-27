import { describe, expect, it } from "vitest";
import { isPublicLegalPath, PUBLIC_LEGAL_PATHS } from "./public-routes";

describe("isPublicLegalPath", () => {
  it("incluye las URLs públicas que Meta pide para la app", () => {
    expect(PUBLIC_LEGAL_PATHS).toEqual(["/privacidad", "/eliminacion-datos"]);
    expect(isPublicLegalPath("/privacidad")).toBe(true);
    expect(isPublicLegalPath("/eliminacion-datos")).toBe(true);
  });

  it("acepta barra final y rechaza rutas con sesión", () => {
    expect(isPublicLegalPath("/privacidad/")).toBe(true);
    expect(isPublicLegalPath("/eliminacion-datos/")).toBe(true);
    expect(isPublicLegalPath("/login")).toBe(false);
    expect(isPublicLegalPath("/dashboard")).toBe(false);
    expect(isPublicLegalPath("/whatsapp")).toBe(false);
    expect(isPublicLegalPath("/")).toBe(false);
  });
});
