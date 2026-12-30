import { describe, expect, it } from "vitest";
import { isMissingFlowsSchemaError } from "./schema";

describe("isMissingFlowsSchemaError", () => {
  it("detecta tabla ausente", () => {
    expect(
      isMissingFlowsSchemaError({
        code: "42P01",
        message: 'relation "public.message_flows" does not exist',
      }),
    ).toBe(true);
  });

  it("detecta schema cache de PostgREST", () => {
    expect(
      isMissingFlowsSchemaError({
        code: "PGRST205",
        message: "Could not find the table 'public.message_flow_steps' in the schema cache",
      }),
    ).toBe(true);
  });

  it("detecta la tabla de varios archivos por paso", () => {
    expect(
      isMissingFlowsSchemaError({
        code: "PGRST205",
        message:
          "Could not find the table 'public.message_flow_step_media' in the schema cache",
      }),
    ).toBe(true);
  });

  it("no confunde otros errores", () => {
    expect(
      isMissingFlowsSchemaError({
        message: "new row violates row-level security policy",
      }),
    ).toBe(false);
  });
});
