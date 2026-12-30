import { describe, expect, it, vi } from "vitest";
import {
  buildWhatsAppMediaPayload,
  buildWhatsAppTextPayload,
  downloadWhatsAppMedia,
  sendWhatsAppMedia,
  sendWhatsAppText,
  whatsappMediaLookupUrl,
  whatsappMediaUrl,
  whatsappMessagesUrl,
  whatsappSupportedMediaMime,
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

describe("WhatsApp Cloud API media", () => {
  it("acepta JPG/PNG y MP4, y arma el payload de imagen", () => {
    expect(whatsappSupportedMediaMime("image", "image/jpeg")).toBe("image/jpeg");
    expect(whatsappSupportedMediaMime("image", "image/webp")).toBeNull();
    expect(whatsappSupportedMediaMime("video", "video/mp4")).toBe("video/mp4");
    expect(
      buildWhatsAppMediaPayload({
        to: "+51987654321",
        kind: "image",
        mediaId: "media-1",
        caption: "Pedido real",
      }),
    ).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "51987654321",
      type: "image",
      image: { id: "media-1", caption: "Pedido real" },
    });
  });

  it("sube el archivo y envía la imagen sin llamar a Meta de verdad", async () => {
    const fetchImpl = vi.fn(async (url: string | URL) => {
      if (String(url) === whatsappMediaUrl(FIXTURE_PHONE_NUMBER_ID)) {
        return new Response(JSON.stringify({ id: "media-fixture-1" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      expect(String(url)).toBe(whatsappMessagesUrl(FIXTURE_PHONE_NUMBER_ID));
      return new Response(JSON.stringify(cloudApiSendSuccessFixture), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const result = await sendWhatsAppMedia({
      to: "51987654321",
      kind: "image",
      bytes: new Uint8Array([1, 2, 3, 4]),
      mime: "image/jpeg",
      filename: "confianza.jpg",
      accessToken: "fixture-access-token",
      phoneNumberId: FIXTURE_PHONE_NUMBER_ID,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toEqual({
      ok: true,
      providerMessageId: "wamid.FIXTURE_OUTBOUND_1",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("baja el pantallazo con el token y no llama a Meta de verdad", async () => {
    const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe("Bearer fixture-access-token");
      if (String(url) === whatsappMediaLookupUrl("media-proof-1")) {
        return new Response(
          JSON.stringify({
            url: "https://example.test/proof.jpg",
            mime_type: "image/jpeg",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      expect(String(url)).toBe("https://example.test/proof.jpg");
      return new Response(new Uint8Array([9, 8, 7]), {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      });
    });

    const result = await downloadWhatsAppMedia({
      mediaId: "media-proof-1",
      accessToken: "fixture-access-token",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.mime).toBe("image/jpeg");
    expect([...result.bytes]).toEqual([9, 8, 7]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
