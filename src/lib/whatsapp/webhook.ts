import type { WhatsAppMessageStatus } from "@/types/database";
import { canSendWhatsAppText, type WhatsAppEnv } from "./env";
import { decideFlowReply } from "./flow-reply";
import { parseWhatsAppWebhookPayload } from "./payload";
import { whatsappWaIdToE164 } from "./phone";
import { verifyHubSignature256 } from "./signature";
import type { WhatsAppWebhookStore } from "./store";
import {
  readWhatsAppVerifyQuery,
  verifyWhatsAppWebhookGet,
} from "./verify";
import {
  formatWhatsAppWebhookId,
  logWhatsAppWebhook,
} from "./webhook-log";

export type SendTextFn = (input: {
  to: string;
  body: string;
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

export async function handleWhatsAppWebhookPost(input: {
  rawBody: string;
  signatureHeader: string | null;
  env: WhatsAppEnv;
  store: WhatsAppWebhookStore;
  sendText: SendTextFn;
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
  logWhatsAppWebhook(
    `parsed messages=${parsed.messages.length} statuses=${parsed.statuses.length}`,
  );

  if (parsed.messages.length === 0) {
    const statusPhoneNumberId =
      parsed.statuses.find((row) => row.phoneNumberId)?.phoneNumberId ?? null;
    logWhatsAppWebhook(
      `skip reason=parser_no_messages messages=0 statuses=${parsed.statuses.length} phone_number_id=${formatWhatsAppWebhookId(statusPhoneNumberId)} tenant_resolved=false`,
    );
  }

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
    if (already) {
      logWhatsAppWebhook(
        `skip reason=duplicate phone_number_id=${formatWhatsAppWebhookId(message.phoneNumberId)} tenant_resolved=unknown`,
      );
      continue;
    }

    const tenant = await input.store.resolveTenant({
      phoneNumberId: message.phoneNumberId,
      displayPhoneNumber: message.displayPhoneNumber,
      configuredPhoneNumberId: input.env.phoneNumberId,
    });
    if (!tenant) {
      logWhatsAppWebhook(
        `skip reason=tenant_null phone_number_id=${formatWhatsAppWebhookId(message.phoneNumberId)} tenant_resolved=false`,
      );
      continue;
    }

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

    const inbound = await input.store.insertInboundMessage({
      tenant,
      conversation,
      providerMessageId: message.providerMessageId,
      messageType: message.messageType,
      bodyText: message.bodyText,
    });
    if (!inbound.inserted) {
      logWhatsAppWebhook(
        `skip reason=duplicate_insert phone_number_id=${formatWhatsAppWebhookId(message.phoneNumberId)} tenant_resolved=true`,
      );
      continue;
    }

    logWhatsAppWebhook(
      `saved phone_number_id=${formatWhatsAppWebhookId(message.phoneNumberId)} tenant_resolved=true`,
    );

    const active = await input.store.loadActiveFlow(tenant);
    const decision = decideFlowReply({
      activeFlowId: active?.flowId ?? null,
      conversationFlowId: inbound.conversation.activeFlowId,
      nextStepIndex: inbound.conversation.nextFlowStepIndex,
      steps: active?.steps ?? [],
    });

    let outboundStatus: WhatsAppMessageStatus = "failed";
    let outboundProviderId: string | null = null;
    let outboundError: string | null = null;

    if (!canSendWhatsAppText(input.env)) {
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
    });

    const advanced = outboundStatus === "sent" && decision.usedFlow;
    await input.store.updateConversationAfterReply({
      conversationId: inbound.conversation.id,
      tenant,
      activeFlowId: decision.flowId,
      nextFlowStepIndex: advanced
        ? decision.nextIndex
        : inbound.conversation.nextFlowStepIndex,
      preview: decision.body,
    });
  }

  return { status: 200, body: "EVENT_RECEIVED" };
}
