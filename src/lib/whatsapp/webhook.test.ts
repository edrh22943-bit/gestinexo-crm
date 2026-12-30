import { describe, expect, it, vi } from "vitest";
import {
  FIXTURE_APP_SECRET,
  FIXTURE_PHONE_NUMBER_ID,
  FIXTURE_VERIFY_TOKEN,
  inboundStatusWebhookFixture,
  inboundTextWebhookFixture,
} from "./fixtures";
import { MemoryWhatsAppStore } from "./memory-store";
import { computeHubSignature256 } from "./signature";
import {
  handleWhatsAppWebhookGet,
  handleWhatsAppWebhookPost,
} from "./webhook";

const configuredEnv = {
  appSecret: FIXTURE_APP_SECRET,
  accessToken: "fixture-access-token",
  verifyToken: FIXTURE_VERIFY_TOKEN,
  phoneNumberId: FIXTURE_PHONE_NUMBER_ID,
};

function signedPost(body: unknown, secret = FIXTURE_APP_SECRET) {
  const rawBody = JSON.stringify(body);
  return {
    rawBody,
    signatureHeader: computeHubSignature256(rawBody, secret),
  };
}

describe("WhatsApp webhook GET verify", () => {
  it("returns the challenge when the token matches", () => {
    const result = handleWhatsAppWebhookGet({
      url: `https://example.test/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${FIXTURE_VERIFY_TOKEN}&hub.challenge=1158201444`,
      verifyToken: FIXTURE_VERIFY_TOKEN,
    });
    expect(result.status).toBe(200);
    expect(result.body).toBe("1158201444");
  });

  it("rejects a wrong verify token", () => {
    const result = handleWhatsAppWebhookGet({
      url: "https://example.test/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1",
      verifyToken: FIXTURE_VERIFY_TOKEN,
    });
    expect(result.status).toBe(403);
  });
});

describe("WhatsApp webhook POST", () => {
  it("rejects an invalid signature when the app secret is set", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn();
    const result = await handleWhatsAppWebhookPost({
      rawBody: JSON.stringify(inboundTextWebhookFixture),
      signatureHeader: "sha256=deadbeef",
      env: configuredEnv,
      store,
      sendText,
    });
    expect(result.status).toBe(401);
    expect(store.messages).toHaveLength(0);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("lee el mensaje y responde según el contexto, no el siguiente paso del flujo", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    store.activeFlow = {
      flowId: "flow-1",
      steps: [
        { position: 0, body_text: "Hola, el adelanto Yape es S/ 20." },
        { position: 1, body_text: "Cuando pagues, envía el pantallazo." },
      ],
    };
    const sendText = vi.fn(async (input: { to: string; body: string }) => {
      void input;
      return {
        ok: true as const,
        providerMessageId: "wamid.FIXTURE_OUTBOUND_1",
      };
    });

    const signed = signedPost(inboundTextWebhookFixture);
    const first = await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });

    expect(first.status).toBe(200);
    expect(store.messages.filter((m) => m.direction === "inbound")).toHaveLength(
      1,
    );
    const firstBody = sendText.mock.calls[0]?.[0]?.body as string;
    expect(firstBody).toMatch(/lentes/i);
    expect(firstBody).not.toBe("Hola, el adelanto Yape es S/ 20.");

    const secondPayload = structuredClone(inboundTextWebhookFixture);
    secondPayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_INBOUND_2";
    secondPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "¿Cuánto cuestan?";
    const second = await handleWhatsAppWebhookPost({
      ...signedPost(secondPayload),
      env: configuredEnv,
      store,
      sendText,
    });
    expect(second.status).toBe(200);
    const secondBody = sendText.mock.calls[1]?.[0]?.body as string;
    expect(secondBody).toMatch(/S\/\s*20|precio/i);
    expect(secondBody).not.toBe("Cuando pagues, envía el pantallazo.");
  });

  it("is idempotent for the same provider message id", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.OUT",
    }));
    const signed = signedPost(inboundTextWebhookFixture);

    await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });
    await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });

    expect(store.messages.filter((m) => m.direction === "inbound")).toHaveLength(
      1,
    );
    expect(sendText).toHaveBeenCalledTimes(1);
  });

  it("responde con el tono de venta aunque no haya flujo activo", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async (input: { to: string; body: string }) => {
      void input;
      return {
        ok: true as const,
        providerMessageId: "wamid.OUT",
      };
    });

    await handleWhatsAppWebhookPost({
      ...signedPost(inboundTextWebhookFixture),
      env: configuredEnv,
      store,
      sendText,
    });

    const body = sendText.mock.calls[0]?.[0]?.body as string;
    expect(body).toMatch(/lentes/i);
    expect(body).not.toMatch(/Un asesor continuará/i);
  });

  it("skips signature checks when WHATSAPP_APP_SECRET is not configured", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.OUT",
    }));

    const result = await handleWhatsAppWebhookPost({
      rawBody: JSON.stringify(inboundTextWebhookFixture),
      signatureHeader: null,
      env: { ...configuredEnv, appSecret: null },
      store,
      sendText,
    });
    expect(result.status).toBe(200);
    expect(store.messages.some((m) => m.direction === "inbound")).toBe(true);
  });

  it("cierra con resumen y, si falta Yape, deja nota interna sin inventar números", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async (input: { to: string; body: string }) => {
      void input;
      return {
        ok: true as const,
        providerMessageId: "wamid.CLOSE",
      };
    });

    const firstPayload = structuredClone(inboundTextWebhookFixture);
    firstPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "Me llamo María Lentes. Mi DNI es 45678912. Agencia Shalom Av Parra";
    await handleWhatsAppWebhookPost({
      ...signedPost(firstPayload),
      env: configuredEnv,
      store,
      sendText,
    });
    const summary = sendText.mock.calls[0]?.[0]?.body as string;
    expect(summary).toMatch(/Resumen de tu pedido/i);
    expect(summary).toMatch(/María Lentes/);
    expect(summary).toMatch(/45678912/);
    expect(summary).toMatch(/Agencia Shalom: AV PARRA 379/);
    expect(summary).toMatch(/Yape, BCP o Banco de la Nación/);
    expect(summary).not.toMatch(/pantallazo/i);

    const secondPayload = structuredClone(inboundTextWebhookFixture);
    secondPayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_INBOUND_YAPE";
    secondPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body = "Yape";
    await handleWhatsAppWebhookPost({
      ...signedPost(secondPayload),
      env: configuredEnv,
      store,
      sendText,
    });
    const yapeReply = sendText.mock.calls[1]?.[0]?.body as string;
    expect(yapeReply).toMatch(/Yape/);
    expect(yapeReply).not.toMatch(/\d{8,}/);
    expect(
      store.messages.some(
        (row) =>
          row.messageType === "internal" &&
          (row.bodyText ?? "").includes("Chat interno"),
      ),
    ).toBe(true);
    expect(sendText).toHaveBeenCalledTimes(2);
  });

  it("si piden fotos, envía todos los archivos del flujo en el orden cargado", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    store.trustMedia = [
      {
        kind: "image",
        mime: "image/jpeg",
        filename: "uno.jpg",
        caption: "Fotos del kit",
        bytes: new Uint8Array([1]),
      },
      {
        kind: "image",
        mime: "image/jpeg",
        filename: "dos.jpg",
        caption: null,
        bytes: new Uint8Array([2]),
      },
      {
        kind: "video",
        mime: "video/mp4",
        filename: "tres.mp4",
        caption: null,
        bytes: new Uint8Array([3]),
      },
    ];
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.TEXT",
    }));
    const sendMedia = vi.fn(async (input: { filename: string }) => ({
      ok: true as const,
      providerMessageId: `wamid.${input.filename}`,
    }));

    const payload = structuredClone(inboundTextWebhookFixture);
    payload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_INBOUND_FOTOS";
    payload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "¿Me mandas fotos?";

    const result = await handleWhatsAppWebhookPost({
      ...signedPost(payload),
      env: configuredEnv,
      store,
      sendText,
      sendMedia,
    });

    expect(result.status).toBe(200);
    expect(sendMedia).toHaveBeenCalledTimes(3);
    expect(sendMedia.mock.calls.map((call) => call[0]?.filename)).toEqual([
      "uno.jpg",
      "dos.jpg",
      "tres.mp4",
    ]);
    expect(
      store.messages
        .filter((row) => row.direction === "outbound" && row.messageType !== "text")
        .map((row) => row.providerMessageId),
    ).toEqual(["wamid.uno.jpg", "wamid.dos.jpg", "wamid.tres.mp4"]);
  });

  it("updates outbound status from a delivery webhook", async () => {
    const store = new MemoryWhatsAppStore();
    store.messages.push({
      id: "msg-status-1",
      providerMessageId: "wamid.FIXTURE_OUTBOUND_1",
      direction: "outbound",
      bodyText: "hola",
      status: "sent",
      conversationId: "conv-1",
      messageType: "text",
      createdAt: "2026-12-28T18:00:00.000Z",
      mediaPath: null,
      mediaMime: null,
    });

    const result = await handleWhatsAppWebhookPost({
      ...signedPost(inboundStatusWebhookFixture),
      env: configuredEnv,
      store,
      sendText: vi.fn(),
    });
    expect(result.status).toBe(200);
    expect(store.messages[0]?.status).toBe("delivered");
  });

  it("guarda nombre, DNI, celular, ciudad y agencia y registra la venta", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async (input: { to: string; body: string }) => {
      void input;
      return {
        ok: true as const,
        providerMessageId: "wamid.SALE",
      };
    });

    const cityPayload = structuredClone(inboundTextWebhookFixture);
    cityPayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_CITY";
    cityPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body = "Arequipa";
    await handleWhatsAppWebhookPost({
      ...signedPost(cityPayload),
      env: configuredEnv,
      store,
      sendText,
    });
    expect(store.leads).toHaveLength(0);

    const dataPayload = structuredClone(inboundTextWebhookFixture);
    dataPayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_DATA";
    dataPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "Mi DNI es 45678912. Agencia Shalom Av Parra";
    await handleWhatsAppWebhookPost({
      ...signedPost(dataPayload),
      env: configuredEnv,
      store,
      sendText,
    });
    expect(sendText.mock.calls.at(-1)?.[0]?.body).toMatch(/nombre completo/i);
    expect(store.leads).toHaveLength(0);
    expect(store.contacts[0]?.name).toBe("María Lentes");

    const namePayload = structuredClone(inboundTextWebhookFixture);
    namePayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_NAME";
    namePayload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "Lucía Vargas Soto";
    await handleWhatsAppWebhookPost({
      ...signedPost(namePayload),
      env: configuredEnv,
      store,
      sendText,
    });

    expect(store.contacts[0]).toMatchObject({
      name: "Lucía Vargas Soto",
      documentNumber: "45678912",
      phone: "+51987654321",
      city: "Arequipa",
      shalomAgency: "AV PARRA 379",
    });
    expect(store.leads).toHaveLength(1);
    expect(store.leads[0]?.paymentStatus).toBe("pendiente_adelanto");
    expect(store.leads[0]?.paymentProofPath).toBeNull();
    expect(store.shalomJobs).toHaveLength(0);
  });

  it("descarga el pantallazo, lo deja en revisión y no aprueba el pago ni encola Shalom", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async (input: { to: string; body: string }) => {
      void input;
      return {
        ok: true as const,
        providerMessageId: "wamid.PROOF",
      };
    });
    const downloadMedia = vi.fn(async () => ({
      ok: true as const,
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mime: "image/jpeg",
    }));

    const cityPayload = structuredClone(inboundTextWebhookFixture);
    cityPayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_CITY_2";
    cityPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body = "Arequipa";
    await handleWhatsAppWebhookPost({
      ...signedPost(cityPayload),
      env: configuredEnv,
      store,
      sendText,
    });

    const dataPayload = structuredClone(inboundTextWebhookFixture);
    dataPayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_DATA_2";
    dataPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "Mi DNI es 45678912. Agencia Shalom Av Parra";
    await handleWhatsAppWebhookPost({
      ...signedPost(dataPayload),
      env: configuredEnv,
      store,
      sendText,
    });

    const namePayload = structuredClone(inboundTextWebhookFixture);
    namePayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_NAME_2";
    namePayload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "Me llamo María Lentes";
    await handleWhatsAppWebhookPost({
      ...signedPost(namePayload),
      env: configuredEnv,
      store,
      sendText,
    });

    const imagePayload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "WABA_FIXTURE",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: {
                  display_phone_number: "15551234567",
                  phone_number_id: FIXTURE_PHONE_NUMBER_ID,
                },
                contacts: [
                  {
                    profile: { name: "María Lentes" },
                    wa_id: "51987654321",
                  },
                ],
                messages: [
                  {
                    from: "51987654321",
                    id: "wamid.FIXTURE_IMAGE_1",
                    timestamp: "1700000200",
                    type: "image",
                    image: {
                      id: "media-proof-1",
                      mime_type: "image/jpeg",
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    await handleWhatsAppWebhookPost({
      ...signedPost(imagePayload),
      env: configuredEnv,
      store,
      sendText,
      downloadMedia,
    });

    expect(downloadMedia).toHaveBeenCalledWith({ mediaId: "media-proof-1" });
    const inboundImage = store.messages.find(
      (row) => row.providerMessageId === "wamid.FIXTURE_IMAGE_1",
    );
    expect(inboundImage?.mediaPath).toMatch(
      /^org-a\/biz-a\/whatsapp\/conv-1\/wamid.FIXTURE_IMAGE_1\.jpg$/,
    );
    expect(store.storedMedia.get(inboundImage!.mediaPath!)?.bytes).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff]),
    );
    expect(store.leads[0]?.paymentProofPath).toBe(inboundImage?.mediaPath);
    expect(store.leads[0]?.paymentStatus).toBe("pendiente_adelanto");
    expect(store.leads[0]?.paymentStatus).not.toBe("adelanto_ok");
    expect(store.shalomJobs).toHaveLength(0);
    const reply = sendText.mock.calls.at(-1)?.[0];
    expect(reply?.body).toMatch(/Lo reviso/i);
    expect(reply?.body).not.toMatch(/adelanto ok|pago confirmado/i);
  });

  it("arma el registro en LUSOFI cuando ya están los datos y el medio de pago", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async (input: { to: string; body: string }) => {
      void input;
      return {
        ok: true as const,
        providerMessageId: "wamid.LUSOFI",
      };
    });
    const registerSale = vi.fn(
      async (input: {
        clientSaleId: string;
        facts: { name: string; city: string };
        inboundText: string | null;
      }) => {
        void input;
        return {
          ok: true as const,
          status: "PENDING_PAYMENT",
          idempotent: false,
        };
      },
    );

    const steps = [
      ["wamid.LUSOFI_CITY", "Arequipa"],
      ["wamid.LUSOFI_DATA", "Me llamo Ana Maria Perez Lopez. Mi DNI es 45678912. Agencia Shalom Av Parra"],
      ["wamid.LUSOFI_PAY", "Yape"],
    ] as const;
    for (const [id, body] of steps) {
      const payload = structuredClone(inboundTextWebhookFixture);
      payload.entry[0]!.changes[0]!.value.messages[0]!.id = id;
      payload.entry[0]!.changes[0]!.value.messages[0]!.text.body = body;
      await handleWhatsAppWebhookPost({
        ...signedPost(payload),
        env: configuredEnv,
        store,
        sendText,
        registerSale,
      });
    }

    expect(registerSale).toHaveBeenCalled();
    const last = registerSale.mock.calls.at(-1)?.[0];
    expect(last?.facts.name).toBe("Ana Maria Perez Lopez");
    expect(last?.facts.city).toBe("Arequipa");
    expect(last?.inboundText).toBe("Yape");
    expect(store.leads[0]?.paymentStatus).toBe("pendiente_adelanto");
    expect(store.shalomJobs).toHaveLength(0);
    expect(
      store.messages.some(
        (row) =>
          row.messageType === "internal" &&
          (row.bodyText ?? "").includes("pendiente de pago"),
      ),
    ).toBe(true);
  });
});
