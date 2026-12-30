import type { WhatsAppMessageStatus } from "@/types/database";
import { canSendWhatsAppText, type WhatsAppEnv } from "./env";
import { parseWhatsAppWebhookPayload } from "./payload";
import { whatsappWaIdToE164 } from "./phone";
import { decideSalesReply } from "./sales-reply";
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
    const sales = await input.store.loadSalesContext({
      tenant,
      contactId: inbound.conversation.contactId,
    });
    const decision = decideSalesReply({
      inboundText: message.bodyText,
      inboundType: message.messageType,
      history,
      contact: {
        name: sales.contact.name ?? inbound.conversation.customerName,
        documentNumber: sales.contact.documentNumber,
        phoneE164:
          sales.contact.phoneE164 ?? inbound.conversation.customerPhoneE164,
      },
      lead: sales.lead,
      flow: sales.flow,
      paymentAccounts: sales.paymentAccounts,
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
