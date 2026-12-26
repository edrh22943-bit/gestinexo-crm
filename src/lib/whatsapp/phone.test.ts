import { describe, expect, it } from "vitest";
import { whatsappWaIdToE164 } from "./phone";

describe("whatsappWaIdToE164", () => {
  it("prefixes Peru mobiles that arrive as 9 digits", () => {
    expect(whatsappWaIdToE164("987654321")).toBe("+51987654321");
  });

  it("adds + to a full international wa_id", () => {
    expect(whatsappWaIdToE164("51987654321")).toBe("+51987654321");
  });
});
