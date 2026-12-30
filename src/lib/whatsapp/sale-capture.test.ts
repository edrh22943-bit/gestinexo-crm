import { describe, expect, it } from "vitest";
import {
  documentFromSaleFacts,
  phoneFromSaleFacts,
  saleTitleFromFacts,
} from "./sale-capture";

describe("sale capture helpers", () => {
  it("normaliza DNI y celular para el contacto", () => {
    expect(documentFromSaleFacts("45678912")).toBe("45678912");
    expect(phoneFromSaleFacts("+51987654321")).toBe("+51987654321");
    expect(phoneFromSaleFacts("987654321")).toBe("+51987654321");
    expect(
      saleTitleFromFacts({
        name: "María Lentes",
        dni: "45678912",
        phone: "+51987654321",
        city: "Arequipa",
        agency: "Cayma",
      }),
    ).toMatch(/María Lentes/);
  });
});
