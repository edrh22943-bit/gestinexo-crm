import { describe, expect, it } from "vitest";
import { parseWhatsAppWebhookPayload } from "./payload";
import {
  buildInboundMediaPath,
  inboundMediaPathBelongsToTenant,
  leadHasPaymentProof,
  normalizeInboundImageMime,
} from "./inbound-media";

describe("inbound WhatsApp media", () => {
  it("lee el id de la imagen del webhook", () => {
    const parsed = parseWhatsAppWebhookPayload({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "10987654321" },
                messages: [
                  {
                    from: "51987654321",
                    id: "wamid.IMG",
                    type: "image",
                    image: { id: "media-1", mime_type: "image/jpeg" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(parsed.messages[0]?.mediaId).toBe("media-1");
    expect(parsed.messages[0]?.mediaMime).toBe("image/jpeg");
    expect(parsed.messages[0]?.bodyText).toBe("[Imagen]");
  });

  it("arma una ruta del tenant y rechaza la de otro negocio", () => {
    const path = buildInboundMediaPath({
      organizationId: "11111111-1111-1111-1111-111111111111",
      businessId: "22222222-2222-2222-2222-222222222222",
      conversationId: "conv-1",
      providerMessageId: "wamid.IMG",
      mime: "image/jpeg",
    });
    expect(path).toBe(
      "11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/whatsapp/conv-1/wamid.IMG.jpg",
    );
    expect(
      inboundMediaPathBelongsToTenant(
        path,
        "11111111-1111-1111-1111-111111111111",
        "22222222-2222-2222-2222-222222222222",
      ),
    ).toBe(true);
    expect(
      inboundMediaPathBelongsToTenant(
        path,
        "11111111-1111-1111-1111-111111111111",
        "33333333-3333-3333-3333-333333333333",
      ),
    ).toBe(false);
    expect(normalizeInboundImageMime("image/jpg")).toBe("image/jpeg");
    expect(leadHasPaymentProof({ paymentProofPath: path })).toBe(true);
  });
});
