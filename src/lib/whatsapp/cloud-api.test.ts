import { describe, expect, it, vi } from "vitest";
import {
  buildWhatsAppTextPayload,
  sendWhatsAppText,
  whatsappMessagesUrl,
} from "./cloud-api";
import {
  cloudApiSendSuccessFixture,
  FIXTURE_PHONE_NUMBER_ID,
} from "./fixtures";

describe("WhatsApp Cloud API send", () => {
  it("builds a text payload with digits-only recipient", () => {
    expect(buildWhatsAppTextPayload("+51987654321", "Hola")).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "51987654321",
      type: "text",
      text: { preview_url: false, body: "Hola" },
    });
  });

  it("posts to Graph API with the fixture token and never needs Meta live", async () => {
    const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toBe(whatsappMessagesUrl(FIXTURE_PHONE_NUMBER_ID));
      expect(init?.method).toBe("POST");
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe("Bearer fixture-access-token");
      expect(JSON.parse(String(init?.body))).toMatchObject({
        messaging_product: "whatsapp",
        to: "51987654321",
        type: "text",
      });
      return new Response(JSON.stringify(cloudApiSendSuccessFixture), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const result = await sendWhatsAppText({
      to: "51987654321",
      body: "Hola, el adelanto Yape es S/ 20.",
      accessToken: "fixture-access-token",
      phoneNumberId: FIXTURE_PHONE_NUMBER_ID,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toEqual({
      ok: true,
      providerMessageId: "wamid.FIXTURE_OUTBOUND_1",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("returns the Graph error message on failure", async () => {
    const fetchImpl = vi.fn(async () => {
      return new Response(
        JSON.stringify({ error: { message: "Invalid OAuth access token" } }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    });

    const result = await sendWhatsAppText({
      to: "51987654321",
      body: "Hola",
      accessToken: "bad-token",
      phoneNumberId: FIXTURE_PHONE_NUMBER_ID,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(401);
      expect(result.error).toMatch(/Invalid OAuth/i);
    }
  });
});
