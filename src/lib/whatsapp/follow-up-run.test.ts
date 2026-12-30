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

const trustBatch = [
  {
    kind: "image" as const,
    mime: "image/jpeg",
    filename: "a.jpg",
    caption: "Pedido entregado",
    bytes: new Uint8Array([1]),
  },
  {
    kind: "video" as const,
    mime: "video/mp4",
    filename: "b.mp4",
    caption: "Mira el video de como uso los lentes.",
    bytes: new Uint8Array([2]),
  },
  {
    kind: "video" as const,
    mime: "video/mp4",
    filename: "c.mp4",
    caption: "Mira el video de como uso los lentes.",
    bytes: new Uint8Array([3]),
  },
];

describe("processWhatsAppFollowUps", () => {
  it("envía el recordatorio y luego solo el texto de la oferta", async () => {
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
    store.trustMedia = trustBatch;

    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.follow",
    }));
    const startedAt = new Date("2026-12-28T17:50:00.000Z");

    const first = await processWhatsAppFollowUps({
      store,
      env,
      sendText,
      now: new Date("2026-12-28T18:10:05.000Z"),
      waitMs: 10 * 60 * 1000,
      startedAt,
    });
    expect(first).toEqual({ reminders: 1, offers: 0 });
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(
      store.messages.some((row) => row.messageType === FOLLOWUP_REMINDER_TYPE),
    ).toBe(true);
    expect(
      store.messages.some(
        (row) => row.messageType === "image" || row.messageType === "video",
      ),
    ).toBe(false);

    store.messages = store.messages.map((row) =>
      row.messageType === FOLLOWUP_REMINDER_TYPE
        ? { ...row, createdAt: "2026-12-28T18:10:05.000Z" }
        : row,
    );

    const second = await processWhatsAppFollowUps({
      store,
      env,
      sendText,
      now: new Date("2026-12-28T18:20:05.000Z"),
      waitMs: 10 * 60 * 1000,
      startedAt,
    });
    expect(second).toEqual({ reminders: 0, offers: 1 });
    expect(sendText).toHaveBeenCalledTimes(2);
    expect(
      store.messages.some((row) => row.messageType === FOLLOWUP_OFFER_TYPE),
    ).toBe(true);
    expect(
      store.messages.filter(
        (row) => row.messageType === "image" || row.messageType === "video",
      ),
    ).toHaveLength(0);
  });

  it("un arranque no reenvía la oferta ni el lote de archivos de un chat viejo", async () => {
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
        createdAt: "2026-12-30T08:09:29.000Z",
      },
      {
        providerMessageId: "out-1",
        direction: "outbound",
        bodyText: "Resumen de tu pedido",
        status: "read",
        conversationId: conversation.id,
        messageType: "text",
        createdAt: "2026-12-30T08:09:34.000Z",
      },
      {
        providerMessageId: "out-reminder",
        direction: "outbound",
        bodyText: "¿Sigues ahí?",
        status: "read",
        conversationId: conversation.id,
        messageType: FOLLOWUP_REMINDER_TYPE,
        createdAt: "2026-12-30T08:19:53.000Z",
      },
      {
        providerMessageId: "out-offer-old",
        direction: "outbound",
        bodyText: "Oferta anterior",
        status: "read",
        conversationId: conversation.id,
        messageType: FOLLOWUP_OFFER_TYPE,
        createdAt: "2026-12-30T07:21:04.000Z",
      },
    );
    store.trustMedia = trustBatch;

    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.follow",
    }));

    const result = await processWhatsAppFollowUps({
      store,
      env,
      sendText,
      now: new Date("2026-12-30T16:11:45.000Z"),
      waitMs: 10 * 60 * 1000,
      startedAt: new Date("2026-12-30T16:10:00.000Z"),
    });

    expect(result).toEqual({ reminders: 0, offers: 0 });
    expect(sendText).not.toHaveBeenCalled();
    expect(
      store.messages.filter((row) => row.messageType === FOLLOWUP_OFFER_TYPE),
    ).toHaveLength(1);
    expect(
      store.messages.filter(
        (row) => row.messageType === "image" || row.messageType === "video",
      ),
    ).toHaveLength(0);
  });
});
