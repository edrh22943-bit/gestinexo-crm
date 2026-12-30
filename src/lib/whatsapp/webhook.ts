import type { WhatsAppMessageStatus } from "@/types/database";
import { canSendWhatsAppText, type WhatsAppEnv } from "./env";
import { parseWhatsAppWebhookPayload } from "./payload";
import { whatsappWaIdToE164 } from "./phone";
import {
  buildInboundMediaPath,
  MAX_INBOUND_IMAGE_BYTES,
  normalizeInboundImageMime,
} from "./inbound-media";
import {
  collectSaleCaptureFacts,
  decideSalesReply,
} from "./sales-reply";
import {
  lusofiInternalNote,
  registerSaleInLusofi,
  type LusofiRegisterResult,
} from "@/lib/lusofi/register";
import type { SaleCaptureFacts, SalesTurn } from "./sales-reply";
import { verifyHubSignature256 } from "./signature";
import type { TrustMediaFile, WhatsAppWebhookStore } from "./store";
import {
  readWhatsAppVerifyQuery,
  verifyWhatsAppWebhookGet,
} from "./verify";

export type SendTextFn = (input: {
  to: string;
  body: string;
}) => Promise<
  | { ok: true; providerMessageId: string | null }
  | { ok: false; error: string }
>;

export type SendMediaFn = (input: {
  to: string;
  kind: "image" | "video";
  bytes: Uint8Array;
  mime: string;
  filename: string;
  caption?: string;
}) => Promise<
  | { ok: true; providerMessageId: string | null }
  | { ok: false; error: string }
>;

export type DownloadMediaFn = (input: {
  mediaId: string;
}) => Promise<
  | { ok: true; bytes: Uint8Array; mime: string }
  | { ok: false; error: string }
>;

export function handleWhatsAppWebhookGet(input: {
  url: string;
  verifyToken: string | null;
}): { status: number; body: string; contentType: string } {
  const query = readWhatsAppVerifyQuery(new URL(input.url).searchParams);
  const result = verifyWhatsAppWebhookGet({
    query,
    verifyToken: input.verifyToken,
  });
  if (!result.ok) {
    return {
      status: result.status,
      body: result.error,
      contentType: "text/plain; charset=utf-8",
    };
  }
  return {
    status: 200,
    body: result.challenge,
    contentType: "text/plain; charset=utf-8",
  };
}

function mapProviderStatus(status: string): WhatsAppMessageStatus | null {
  if (status === "sent" || status === "delivered" || status === "read") {
    return status;
  }
  if (status === "failed") return "failed";
  return null;
}

export async function sendTrustMediaFiles(input: {
  to: string;
  files: TrustMediaFile[];
  sendMedia?: SendMediaFn;
  canSend: boolean;
}): Promise<
  Array<{
    file: TrustMediaFile;
    status: WhatsAppMessageStatus;
    providerMessageId: string | null;
    error: string | null;
  }>
> {
  const results: Array<{
    file: TrustMediaFile;
    status: WhatsAppMessageStatus;
    providerMessageId: string | null;
    error: string | null;
  }> = [];
  if (!input.sendMedia || !input.canSend) return results;

  for (const file of input.files) {
    const sent = await input.sendMedia({
      to: input.to,
      kind: file.kind,
      bytes: file.bytes,
      mime: file.mime,
      filename: file.filename,
      caption: file.caption ?? undefined,
    });
    results.push({
      file,
      status: sent.ok ? "sent" : "failed",
      providerMessageId: sent.ok ? sent.providerMessageId : null,
      error: sent.ok ? null : sent.error,
    });
  }
  return results;
}

export async function handleWhatsAppWebhookPost(input: {
  rawBody: string;
  signatureHeader: string | null;
  env: WhatsAppEnv;
  store: WhatsAppWebhookStore;
  sendText: SendTextFn;
  sendMedia?: SendMediaFn;
  downloadMedia?: DownloadMediaFn;
  registerSale?: (input: {
    clientSaleId: string;
    facts: SaleCaptureFacts;
    inboundText: string | null;
    history: SalesTurn[];
  }) => Promise<LusofiRegisterResult>;
}): Promise<{ status: number; body: string }> {
  const signatureOk = verifyHubSignature256({
    rawBody: input.rawBody,
    signatureHeader: input.signatureHeader,
    appSecret: input.env.appSecret,
  });
  if (!signatureOk) {
    return { status: 401, body: "Invalid signature" };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(input.rawBody) as unknown;
  } catch {
    return { status: 400, body: "Invalid JSON" };
  }

  const parsed = parseWhatsAppWebhookPayload(payload);

  for (const status of parsed.statuses) {
    const mapped = mapProviderStatus(status.status);
    if (!mapped) continue;
    await input.store.updateMessageStatus({
      providerMessageId: status.providerMessageId,
      status: mapped,
    });
  }

  for (const message of parsed.messages) {
    const already = await input.store.findMessageByProviderId(
      message.providerMessageId,
    );
    if (already) continue;

    const tenant = await input.store.resolveTenant({
      phoneNumberId: message.phoneNumberId,
      displayPhoneNumber: message.displayPhoneNumber,
      configuredPhoneNumberId: input.env.phoneNumberId,
    });
    if (!tenant) continue;

    const phoneE164 = whatsappWaIdToE164(message.fromWaId);
    const { contactId } = await input.store.upsertContact({
      tenant,
      phoneE164,
      waId: message.fromWaId,
      name: message.profileName,
    });

    const conversation = await input.store.upsertConversation({
      tenant,
      contactId,
      customerWaId: message.fromWaId,
      customerPhoneE164: phoneE164,
      customerName: message.profileName,
    });

    const history = await input.store.listConversationTurns({
      tenant,
      conversationId: conversation.id,
    });

    const inbound = await input.store.insertInboundMessage({
      tenant,
      conversation,
      providerMessageId: message.providerMessageId,
      messageType: message.messageType,
      bodyText: message.bodyText,
    });
    if (!inbound.inserted) continue;

    let savedMediaPath: string | null = null;
    try {
      savedMediaPath = await persistInboundImage({
        store: input.store,
        downloadMedia: input.downloadMedia,
        tenant,
        conversationId: inbound.conversation.id,
        messageId: inbound.messageId,
        providerMessageId: message.providerMessageId,
        messageType: message.messageType,
        mediaId: message.mediaId,
        mediaMime: message.mediaMime,
      });
    } catch {
      savedMediaPath = null;
    }

    const sales = await input.store.loadSalesContext({
      tenant,
      contactId: inbound.conversation.contactId,
    });
    const replyInput = {
      inboundText: message.bodyText,
      inboundType: message.messageType,
      history,
      contact: {
        name: sales.contact.name ?? inbound.conversation.customerName,
        documentNumber: sales.contact.documentNumber,
        phoneE164:
          sales.contact.phoneE164 ?? inbound.conversation.customerPhoneE164,
        city: sales.contact.city,
        shalomAgency: sales.contact.shalomAgency,
      },
      lead: sales.lead,
      flow: sales.flow,
      paymentAccounts: sales.paymentAccounts,
    };
    const captureFacts = collectSaleCaptureFacts(replyInput);
    let lusofiNote: string | null = null;
    try {
      if (captureFacts && inbound.conversation.contactId) {
        const saved = await input.store.saveSaleCapture({
          tenant,
          contactId: inbound.conversation.contactId,
          facts: captureFacts,
        });
        const register = input.registerSale ?? registerSaleInLusofi;
        const registered = await register({
          clientSaleId: saved.leadId ?? inbound.conversation.contactId,
          facts: captureFacts,
          inboundText: message.bodyText,
          history,
        });
        lusofiNote = lusofiInternalNote(registered);
      }
      if (savedMediaPath || captureFacts) {
        await input.store.attachPaymentProof({
          tenant,
          contactId: inbound.conversation.contactId,
          conversationId: inbound.conversation.id,
          mediaPath: savedMediaPath,
        });
      }
    } catch {
      // El chat sigue respondiendo aunque falte la migración de captura.
    }

    const refreshed = captureFacts
      ? await input.store.loadSalesContext({
          tenant,
          contactId: inbound.conversation.contactId,
        })
      : sales;
    const decision = decideSalesReply({
      ...replyInput,
      contact: {
        name: refreshed.contact.name ?? inbound.conversation.customerName,
        documentNumber: refreshed.contact.documentNumber,
        phoneE164:
          refreshed.contact.phoneE164 ??
          inbound.conversation.customerPhoneE164,
        city: refreshed.contact.city,
        shalomAgency: refreshed.contact.shalomAgency,
      },
      lead: refreshed.lead,
    });

    let outboundStatus: WhatsAppMessageStatus = "failed";
    let outboundProviderId: string | null = null;
    let outboundError: string | null = null;
    const canSend = canSendWhatsAppText(input.env);

    if (!canSend) {
      outboundError = "Cloud API no configurada (faltan token o phone number id)";
    } else {
      const sent = await input.sendText({
        to: message.fromWaId,
        body: decision.body,
      });
      if (sent.ok) {
        outboundStatus = "sent";
        outboundProviderId = sent.providerMessageId;
      } else {
        outboundError = sent.error;
      }
    }

    await input.store.insertOutboundMessage({
      tenant,
      conversation: inbound.conversation,
      bodyText: decision.body,
      providerMessageId: outboundProviderId,
      status: outboundStatus,
      errorMessage: outboundError,
      messageType: "text",
    });

    if (decision.internalNote) {
      await input.store.insertOutboundMessage({
        tenant,
        conversation: inbound.conversation,
        bodyText: decision.internalNote,
        providerMessageId: null,
        status: "sent",
        errorMessage: null,
        messageType: "internal",
      });
    }

    if (lusofiNote) {
      await input.store.insertOutboundMessage({
        tenant,
        conversation: inbound.conversation,
        bodyText: lusofiNote,
        providerMessageId: null,
        status: "sent",
        errorMessage: null,
        messageType: "internal",
      });
    }

    if (decision.sendTrustMedia) {
      const files = await input.store.loadTrustMedia(tenant);
      const mediaResults = await sendTrustMediaFiles({
        to: message.fromWaId,
        files,
        sendMedia: input.sendMedia,
        canSend,
      });
      for (const media of mediaResults) {
        await input.store.insertOutboundMessage({
          tenant,
          conversation: inbound.conversation,
          bodyText:
            media.file.caption ||
            (media.file.kind === "image" ? "[Imagen]" : "[Video]"),
          providerMessageId: media.providerMessageId,
          status: media.status,
          errorMessage: media.error,
          messageType: media.file.kind,
        });
      }
    }

    await input.store.updateConversationAfterReply({
      conversationId: inbound.conversation.id,
      tenant,
      activeFlowId: inbound.conversation.activeFlowId,
      nextFlowStepIndex: inbound.conversation.nextFlowStepIndex,
      preview: decision.body,
    });
  }

  return { status: 200, body: "EVENT_RECEIVED" };
}

async function persistInboundImage(input: {
  store: WhatsAppWebhookStore;
  downloadMedia?: DownloadMediaFn;
  tenant: { organizationId: string; businessId: string };
  conversationId: string;
  messageId: string;
  providerMessageId: string;
  messageType: string;
  mediaId: string | null;
  mediaMime: string | null;
}): Promise<string | null> {
  if (input.messageType !== "image" || !input.mediaId || !input.downloadMedia) {
    return null;
  }
  const downloaded = await input.downloadMedia({ mediaId: input.mediaId });
  if (!downloaded.ok) return null;
  if (downloaded.bytes.byteLength > MAX_INBOUND_IMAGE_BYTES) return null;
  const mime =
    normalizeInboundImageMime(downloaded.mime) ??
    normalizeInboundImageMime(input.mediaMime);
  if (!mime) return null;
  const mediaPath = buildInboundMediaPath({
    organizationId: input.tenant.organizationId,
    businessId: input.tenant.businessId,
    conversationId: input.conversationId,
    providerMessageId: input.providerMessageId,
    mime,
  });
  await input.store.saveInboundMessageMedia({
    tenant: input.tenant,
    messageId: input.messageId,
    mediaPath,
    mediaMime: mime,
    bytes: downloaded.bytes,
  });
  return mediaPath;
}
