import { canSendWhatsAppText, type WhatsAppEnv } from "./env";
import {
  decideFollowUp,
  FOLLOWUP_OFFER_TYPE,
  FOLLOWUP_REMINDER_TYPE,
  followUpWaitMs,
} from "./follow-up";
import {
  buildFollowUpOffer,
  buildFollowUpReminder,
} from "./sales-reply";
import type { SendMediaFn, SendTextFn } from "./webhook";
import { sendTrustMediaFiles } from "./webhook";
import type { WhatsAppWebhookStore } from "./store";

export async function processWhatsAppFollowUps(input: {
  store: WhatsAppWebhookStore;
  env: WhatsAppEnv;
  sendText: SendTextFn;
  sendMedia?: SendMediaFn;
  now?: Date;
  waitMs?: number;
}): Promise<{ reminders: number; offers: number }> {
  const now = input.now ?? new Date();
  const waitMs = input.waitMs ?? followUpWaitMs();
  const conversations = await input.store.listFollowUpConversations(now);
  let reminders = 0;
  let offers = 0;
  const canSend = canSendWhatsAppText(input.env);

  for (const row of conversations) {
    const kind = decideFollowUp({
      messages: row.messages,
      now,
      waitMs,
    });
    if (!kind) continue;

    const sales = await input.store.loadSalesContext({
      tenant: row.tenant,
      contactId: row.conversation.contactId,
    });
    const body =
      kind === "reminder"
        ? buildFollowUpReminder()
        : buildFollowUpOffer({ flow: sales.flow, lead: sales.lead });

    let status: "sent" | "failed" = "failed";
    let providerMessageId: string | null = null;
    let errorMessage: string | null = null;
    if (!canSend) {
      errorMessage = "Cloud API no configurada (faltan token o phone number id)";
    } else {
      const sent = await input.sendText({
        to: row.conversation.customerWaId,
        body,
      });
      if (sent.ok) {
        status = "sent";
        providerMessageId = sent.providerMessageId;
      } else {
        errorMessage = sent.error;
      }
    }

    await input.store.insertOutboundMessage({
      tenant: row.tenant,
      conversation: row.conversation,
      bodyText: body,
      providerMessageId,
      status,
      errorMessage,
      messageType:
        kind === "reminder" ? FOLLOWUP_REMINDER_TYPE : FOLLOWUP_OFFER_TYPE,
    });

    if (kind === "offer") {
      const files = await input.store.loadTrustMedia(row.tenant);
      const mediaResults = await sendTrustMediaFiles({
        to: row.conversation.customerWaId,
        files,
        sendMedia: input.sendMedia,
        canSend,
      });
      for (const media of mediaResults) {
        await input.store.insertOutboundMessage({
          tenant: row.tenant,
          conversation: row.conversation,
          bodyText:
            media.file.caption ||
            (media.file.kind === "image" ? "[Imagen]" : "[Video]"),
          providerMessageId: media.providerMessageId,
          status: media.status,
          errorMessage: media.error,
          messageType: media.file.kind,
        });
      }
      offers += 1;
    } else {
      reminders += 1;
    }

    await input.store.updateConversationAfterReply({
      conversationId: row.conversation.id,
      tenant: row.tenant,
      activeFlowId: row.conversation.activeFlowId,
      nextFlowStepIndex: row.conversation.nextFlowStepIndex,
      preview: body,
    });
  }

  return { reminders, offers };
}
