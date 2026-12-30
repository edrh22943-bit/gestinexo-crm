import { describe, expect, it } from "vitest";
import { resolveLusofiAgency } from "./agency";

describe("agencia exacta de LUSOFI", () => {
  it("convierte Av Parra en Arequipa al nombre exacto de la lista", () => {
    expect(resolveLusofiAgency("Av Parra", "Arequipa")).toBe("AV PARRA 379");
    expect(resolveLusofiAgency("Av Parra en Arequipa", "Arequipa")).toBe(
      "AV PARRA 379",
    );
  });

  it("no inventa una agencia si el número no coincide o hay varias", () => {
    expect(resolveLusofiAgency("Av Parra 329", "Arequipa")).toBeNull();
    expect(resolveLusofiAgency("Lima", "Lima")).toBeNull();
    expect(resolveLusofiAgency("Cayma", "Arequipa")).toBeNull();
  });
});
