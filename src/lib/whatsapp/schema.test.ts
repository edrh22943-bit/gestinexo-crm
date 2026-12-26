import { describe, expect, it } from "vitest";
import { isMissingWhatsAppSchemaError } from "./schema";

describe("isMissingWhatsAppSchemaError", () => {
  it("detects a missing conversations table", () => {
    expect(
      isMissingWhatsAppSchemaError({
        code: "PGRST205",
        message:
          "Could not find the table 'public.whatsapp_conversations' in the schema cache",
      }),
    ).toBe(true);
  });

  it("does not treat RLS errors as missing schema", () => {
    expect(
      isMissingWhatsAppSchemaError({
        message: "new row violates row-level security policy",
      }),
    ).toBe(false);
  });
});
