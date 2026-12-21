import { describe, expect, it } from "vitest";
import { toUserFacingCrmError } from "./errors";

describe("toUserFacingCrmError", () => {
  it("maps FK restrict when deleting a contact with leads", () => {
    const msg = toUserFacingCrmError(
      {
        code: "23503",
        message:
          'update or delete on table "contacts" violates foreign key constraint',
      },
      "contact",
    );
    expect(msg).toMatch(/oportunidades vinculadas/i);
  });

  it("maps unique violations", () => {
    expect(
      toUserFacingCrmError(
        { code: "23505", message: "duplicate key value violates unique constraint" },
        "lead",
      ),
    ).toMatch(/Ya existe/i);
  });

  it("maps RLS denials", () => {
    expect(
      toUserFacingCrmError(
        { message: "new row violates row-level security policy" },
        "contact",
      ),
    ).toMatch(/permiso/i);
  });

  it("preserves Spanish validation messages", () => {
    expect(toUserFacingCrmError("El nombre es obligatorio", "contact")).toBe(
      "El nombre es obligatorio",
    );
  });

  it("falls back to generic Spanish for opaque English errors", () => {
    expect(toUserFacingCrmError(new Error("something weird"), "lead")).toMatch(
      /oportunidad/i,
    );
  });

  it("maps duplicate stage name", () => {
    expect(
      toUserFacingCrmError(
        { code: "23505", message: "duplicate key value violates unique constraint" },
        "stage",
      ),
    ).toMatch(/etapa con ese nombre/i);
  });

  it("maps empty flow step check constraint", () => {
    expect(
      toUserFacingCrmError(
        { code: "23514", message: "violates check constraint" },
        "flow_step",
      ),
    ).toMatch(/texto, una imagen o un video/i);
  });
});
