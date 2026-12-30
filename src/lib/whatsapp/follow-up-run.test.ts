import { describe, expect, it, vi } from "vitest";
import { FOLLOWUP_OFFER_TYPE, FOLLOWUP_REMINDER_TYPE } from "./follow-up";
import { processWhatsAppFollowUps } from "./follow-up-run";
import { MemoryWhatsAppStore } from "./memory-store";

const env = {
  appSecret: "secret",
  accessToken: "token",
  verifyToken: "verify",
  phoneNumberId: "phone-1",
};

describe("processWhatsAppFollowUps", () => {
  it("envía recordatorio y luego oferta con la foto que ya está cargada", async () => {
    const store = new MemoryWhatsAppStore();
    const conversation = await store.upsertConversation({
      tenant: store.tenant!,
      contactId: "contact-1",
      customerWaId: "51987654321",
      customerPhoneE164: "+51987654321",
      customerName: "María",
    });
    store.messages.push(
      {
        providerMessageId: "in-1",
        direction: "inbound",
        bodyText: "Hola",
        status: "received",
        conversationId: conversation.id,
        messageType: "text",
        createdAt: "2026-12-28T18:00:00.000Z",
      },
      {
        providerMessageId: "out-1",
        direction: "outbound",
        bodyText: "Hola. ¿A qué ciudad te los mando?",
        status: "sent",
        conversationId: conversation.id,
        messageType: "text",
        createdAt: "2026-12-28T18:00:05.000Z",
      },
    );
    store.trustMedia = [
      {
        kind: "image",
        mime: "image/jpeg",
        filename: "confianza.jpg",
        caption: "Pedido entregado",
        bytes: new Uint8Array([1, 2, 3]),
      },
    ];

    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.follow",
    }));
    const sendMedia = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.media",
    }));

    const first = await processWhatsAppFollowUps({
      store,
      env,
      sendText,
      sendMedia,
      now: new Date("2026-12-28T18:10:05.000Z"),
      waitMs: 10 * 60 * 1000,
    });
    expect(first).toEqual({ reminders: 1, offers: 0 });
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(sendMedia).not.toHaveBeenCalled();
    expect(
      store.messages.some((row) => row.messageType === FOLLOWUP_REMINDER_TYPE),
    ).toBe(true);

    store.messages = store.messages.map((row) =>
      row.messageType === FOLLOWUP_REMINDER_TYPE
        ? { ...row, createdAt: "2026-12-28T18:10:05.000Z" }
        : row,
    );

    const second = await processWhatsAppFollowUps({
      store,
      env,
      sendText,
      sendMedia,
      now: new Date("2026-12-28T18:20:05.000Z"),
      waitMs: 10 * 60 * 1000,
    });
    expect(second).toEqual({ reminders: 0, offers: 1 });
    expect(sendMedia).toHaveBeenCalledTimes(1);
    expect(
      store.messages.some((row) => row.messageType === FOLLOWUP_OFFER_TYPE),
    ).toBe(true);
  });

  it("en la oferta reenvía varios archivos en el mismo orden", async () => {
    const store = new MemoryWhatsAppStore();
    const conversation = await store.upsertConversation({
      tenant: store.tenant!,
      contactId: "contact-1",
      customerWaId: "51987654321",
      customerPhoneE164: "+51987654321",
      customerName: "María",
    });
    store.messages.push(
      {
        providerMessageId: "in-1",
        direction: "inbound",
        bodyText: "Hola",
        status: "received",
        conversationId: conversation.id,
        messageType: "text",
        createdAt: "2026-12-28T18:00:00.000Z",
      },
      {
        providerMessageId: "out-1",
        direction: "outbound",
        bodyText: "Hola. ¿A qué ciudad te los mando?",
        status: "sent",
        conversationId: conversation.id,
        messageType: "text",
        createdAt: "2026-12-28T18:00:05.000Z",
      },
      {
        providerMessageId: "out-reminder",
        direction: "outbound",
        bodyText: "Sigo atento",
        status: "sent",
        conversationId: conversation.id,
        messageType: FOLLOWUP_REMINDER_TYPE,
        createdAt: "2026-12-28T18:10:05.000Z",
      },
    );
    store.trustMedia = [
      {
        kind: "image",
        mime: "image/jpeg",
        filename: "a.jpg",
        caption: "Pedido entregado",
        bytes: new Uint8Array([1]),
      },
      {
        kind: "video",
        mime: "video/mp4",
        filename: "b.mp4",
        caption: null,
        bytes: new Uint8Array([2]),
      },
    ];

    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.follow",
    }));
    const sendMedia = vi.fn(async (input: { filename: string }) => ({
      ok: true as const,
      providerMessageId: `wamid.${input.filename}`,
    }));

    const result = await processWhatsAppFollowUps({
      store,
      env,
      sendText,
      sendMedia,
      now: new Date("2026-12-28T18:20:05.000Z"),
      waitMs: 10 * 60 * 1000,
    });
    expect(result).toEqual({ reminders: 0, offers: 1 });
    expect(sendMedia.mock.calls.map((call) => call[0]?.filename)).toEqual([
      "a.jpg",
      "b.mp4",
    ]);
  });
});
