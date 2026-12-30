export type InboundWhatsAppMessage = {
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  fromWaId: string;
  profileName: string | null;
  providerMessageId: string;
  messageType: string;
  bodyText: string | null;
  timestamp: string | null;
  mediaId: string | null;
  mediaMime: string | null;
};

export type WhatsAppStatusUpdate = {
  providerMessageId: string;
  status: string;
  phoneNumberId: string | null;
};

export type ParsedWhatsAppWebhook = {
  messages: InboundWhatsAppMessage[];
  statuses: WhatsAppStatusUpdate[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function extractMedia(message: Record<string, unknown>): {
  mediaId: string | null;
  mediaMime: string | null;
} {
  const type = asString(message.type) ?? "unknown";
  if (type !== "image") {
    return { mediaId: null, mediaMime: null };
  }
  const image = asRecord(message.image);
  return {
    mediaId: asString(image?.id),
    mediaMime: asString(image?.mime_type),
  };
}

function extractBodyText(message: Record<string, unknown>): string | null {
  const type = asString(message.type) ?? "unknown";
  if (type === "text") {
    const text = asRecord(message.text);
    return asString(text?.body);
  }
  if (type === "image") {
    const image = asRecord(message.image);
    return asString(image?.caption) ?? "[Imagen]";
  }
  if (type === "video") {
    const video = asRecord(message.video);
    return asString(video?.caption) ?? "[Video]";
  }
  if (type === "audio") {
    return "[Audio]";
  }
  if (type === "document") {
    const document = asRecord(message.document);
    return asString(document?.caption) ?? asString(document?.filename) ?? "[Documento]";
  }
  if (type === "sticker") {
    return "[Sticker]";
  }
  if (type === "button") {
    const button = asRecord(message.button);
    return asString(button?.text);
  }
  if (type === "interactive") {
    const interactive = asRecord(message.interactive);
    const buttonReply = asRecord(interactive?.button_reply);
    const listReply = asRecord(interactive?.list_reply);
    return (
      asString(buttonReply?.title) ??
      asString(listReply?.title) ??
      "[Mensaje interactivo]"
    );
  }
  return `[${type}]`;
}

/**
 * Parses a Meta WhatsApp Cloud API webhook JSON body.
 * Ignores unknown shapes instead of throwing so the route can still ACK 200.
 */
export function parseWhatsAppWebhookPayload(
  payload: unknown,
): ParsedWhatsAppWebhook {
  const messages: InboundWhatsAppMessage[] = [];
  const statuses: WhatsAppStatusUpdate[] = [];
  const root = asRecord(payload);
  if (!root) return { messages, statuses };

  const entries = Array.isArray(root.entry) ? root.entry : [];
  for (const entry of entries) {
    const entryRec = asRecord(entry);
    const changes = Array.isArray(entryRec?.changes) ? entryRec.changes : [];
    for (const change of changes) {
      const changeRec = asRecord(change);
      const value = asRecord(changeRec?.value);
      if (!value) continue;

      const metadata = asRecord(value.metadata);
      const phoneNumberId = asString(metadata?.phone_number_id);
      const displayPhoneNumber = asString(metadata?.display_phone_number);

      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const namesByWaId = new Map<string, string>();
      for (const contact of contacts) {
        const contactRec = asRecord(contact);
        const waId = asString(contactRec?.wa_id);
        const profile = asRecord(contactRec?.profile);
        const name = asString(profile?.name);
        if (waId && name) namesByWaId.set(waId, name);
      }

      const inbound = Array.isArray(value.messages) ? value.messages : [];
      for (const raw of inbound) {
        const message = asRecord(raw);
        if (!message || !phoneNumberId) continue;
        const providerMessageId = asString(message.id);
        const fromWaId = asString(message.from);
        if (!providerMessageId || !fromWaId) continue;
        const media = extractMedia(message);
        messages.push({
          phoneNumberId,
          displayPhoneNumber,
          fromWaId,
          profileName: namesByWaId.get(fromWaId) ?? null,
          providerMessageId,
          messageType: asString(message.type) ?? "unknown",
          bodyText: extractBodyText(message),
          timestamp: asString(message.timestamp),
          mediaId: media.mediaId,
          mediaMime: media.mediaMime,
        });
      }

      const statusRows = Array.isArray(value.statuses) ? value.statuses : [];
      for (const raw of statusRows) {
        const row = asRecord(raw);
        const providerMessageId = asString(row?.id);
        const status = asString(row?.status);
        if (!providerMessageId || !status) continue;
        statuses.push({
          providerMessageId,
          status,
          phoneNumberId,
        });
      }
    }
  }

  return { messages, statuses };
}
