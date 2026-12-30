import "server-only";

import type { WhatsAppMessageStatus } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { MESSAGE_FLOW_MEDIA_BUCKET } from "@/lib/flows/media";
import { isMissingFlowsSchemaError } from "@/lib/flows/schema";
import { orderTrustMediaForSend } from "@/lib/flows/trust-media-order";
import { coerceLeadAmount } from "@/lib/leads/amount";
import { isMissingWhatsAppSchemaError } from "./schema";
import { WHATSAPP_INBOUND_MEDIA_BUCKET } from "./inbound-media";
import {
  DEFAULT_SALE_DEPOSIT_SOLES,
  SALE_CAPTURE_STAGE_NAME,
  documentFromSaleFacts,
  phoneFromSaleFacts,
  saleTitleFromFacts,
  tidySaleText,
} from "./sale-capture";
import type { SaleCaptureFacts } from "./sales-reply";
import {
  isPaymentMethodId,
  type PaymentAccountDetails,
} from "@/lib/payments/accounts";
import { isMissingPaymentAccountsSchemaError } from "@/lib/payments/schema";
import { flowKnowledgeFromTexts } from "./sales-reply";
import type {
  FollowUpConversation,
  InsertInboundResult,
  TrustMediaFile,
  WhatsAppConversationRecord,
  WhatsAppTenant,
  WhatsAppWebhookStore,
} from "./store";

type AdminClient = ReturnType<typeof createAdminClient>;

function conversationFromRow(row: {
  id: string;
  organization_id: string;
  business_id: string;
  contact_id: string | null;
  customer_wa_id: string;
  customer_phone_e164: string | null;
  customer_name: string | null;
  active_flow_id: string | null;
  next_flow_step_index: number;
}): WhatsAppConversationRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    businessId: row.business_id,
    contactId: row.contact_id,
    customerWaId: row.customer_wa_id,
    customerPhoneE164: row.customer_phone_e164,
    customerName: row.customer_name,
    activeFlowId: row.active_flow_id,
    nextFlowStepIndex: row.next_flow_step_index,
  };
}

export function createSupabaseWhatsAppStore(
  client?: AdminClient,
): WhatsAppWebhookStore {
  const db = () => client ?? createAdminClient();
  return {
    async resolveTenant(input) {
      if (
        input.configuredPhoneNumberId &&
        input.phoneNumberId !== input.configuredPhoneNumberId
      ) {
        return null;
      }

      const { data: existing, error } = await db()
        .from("whatsapp_connections")
        .select("organization_id, business_id")
        .eq("phone_number_id", input.phoneNumberId)
        .maybeSingle();

      if (error) {
        if (isMissingWhatsAppSchemaError(error)) return null;
        throw error;
      }

      if (existing) {
        return {
          organizationId: existing.organization_id,
          businessId: existing.business_id,
        };
      }

      // Un solo negocio en el CRM: vincular el número configurado en el primer webhook.
      const { data: businesses, error: bizError } = await db()
        .from("businesses")
        .select("id, organization_id")
        .limit(2);

      if (bizError || !businesses || businesses.length !== 1) {
        return null;
      }

      const only = businesses[0]!;
      const { error: insertError } = await db().from("whatsapp_connections").insert({
        organization_id: only.organization_id,
        business_id: only.id,
        phone_number_id: input.phoneNumberId,
        display_phone_number: input.displayPhoneNumber,
      });

      if (insertError) {
        const { data: raced } = await db()
          .from("whatsapp_connections")
          .select("organization_id, business_id")
          .eq("phone_number_id", input.phoneNumberId)
          .maybeSingle();
        if (!raced) return null;
        return {
          organizationId: raced.organization_id,
          businessId: raced.business_id,
        };
      }

      return { organizationId: only.organization_id, businessId: only.id };
    },

    async findMessageByProviderId(providerMessageId) {
      const { data, error } = await db()
        .from("whatsapp_messages")
        .select("id")
        .eq("provider_message_id", providerMessageId)
        .maybeSingle();
      if (error) {
        if (isMissingWhatsAppSchemaError(error)) return false;
        throw error;
      }
      return Boolean(data?.id);
    },

    async upsertContact(input) {
      if (!input.phoneE164) {
        return { contactId: null };
      }

      const { data: existing } = await db()
        .from("contacts")
        .select("id, name")
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId)
        .eq("phone_e164", input.phoneE164)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (existing) {
        return { contactId: existing.id };
      }

      const name =
        input.name?.trim() ||
        `WhatsApp ${input.phoneE164}`;

      const { data: created, error } = await db()
        .from("contacts")
        .insert({
          organization_id: input.tenant.organizationId,
          business_id: input.tenant.businessId,
          name,
          phone_e164: input.phoneE164,
        })
        .select("id")
        .maybeSingle();

      if (error || !created) {
        return { contactId: null };
      }
      return { contactId: created.id };
    },

    async upsertConversation(input) {
      const { data: existing, error } = await db()
        .from("whatsapp_conversations")
        .select("*")
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId)
        .eq("customer_wa_id", input.customerWaId)
        .maybeSingle();

      if (error) throw error;

      const now = new Date().toISOString();
      if (existing) {
        const { data: updated, error: updateError } = await db()
          .from("whatsapp_conversations")
          .update({
            contact_id: input.contactId ?? existing.contact_id,
            customer_phone_e164:
              input.customerPhoneE164 ?? existing.customer_phone_e164,
            customer_name: input.customerName ?? existing.customer_name,
            last_message_at: now,
            updated_at: now,
          })
          .eq("id", existing.id)
          .eq("organization_id", input.tenant.organizationId)
          .eq("business_id", input.tenant.businessId)
          .select("*")
          .maybeSingle();
        if (updateError || !updated) throw updateError ?? new Error("conversation update failed");
        return conversationFromRow(updated);
      }

      const { data: created, error: insertError } = await db()
        .from("whatsapp_conversations")
        .insert({
          organization_id: input.tenant.organizationId,
          business_id: input.tenant.businessId,
          contact_id: input.contactId,
          customer_wa_id: input.customerWaId,
          customer_phone_e164: input.customerPhoneE164,
          customer_name: input.customerName,
          last_message_at: now,
        })
        .select("*")
        .maybeSingle();

      if (insertError || !created) {
        if (insertError?.code === "23505") {
          const { data: raced } = await db()
            .from("whatsapp_conversations")
            .select("*")
            .eq("organization_id", input.tenant.organizationId)
            .eq("business_id", input.tenant.businessId)
            .eq("customer_wa_id", input.customerWaId)
            .maybeSingle();
          if (raced) return conversationFromRow(raced);
        }
        throw insertError ?? new Error("conversation insert failed");
      }
      return conversationFromRow(created);
    },

    async insertInboundMessage(input): Promise<InsertInboundResult> {
      const { data, error } = await db()
        .from("whatsapp_messages")
        .insert({
          organization_id: input.tenant.organizationId,
          business_id: input.tenant.businessId,
          conversation_id: input.conversation.id,
          contact_id: input.conversation.contactId,
          direction: "inbound",
          provider_message_id: input.providerMessageId,
          message_type: input.messageType,
          body_text: input.bodyText,
          status: "received",
        })
        .select("id")
        .maybeSingle();

      if (error) {
        if (error.code === "23505") {
          return { inserted: false, reason: "duplicate" };
        }
        throw error;
      }
      if (!data?.id) {
        throw new Error("inbound insert failed");
      }

      const preview = input.bodyText?.slice(0, 180) ?? null;
      await db()
        .from("whatsapp_conversations")
        .update({
          last_message_preview: preview,
          last_message_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", input.conversation.id)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId);

      return {
        inserted: true,
        conversation: input.conversation,
        messageId: data.id,
      };
    },

    async loadActiveFlow(tenant) {
      const loaded = await loadFlowSteps(db(), tenant, true);
      if (!loaded) return null;
      return {
        flowId: loaded.flowId,
        steps: loaded.steps.map((step) => ({
          position: step.position,
          body_text: step.body_text,
        })),
      };
    },

    async loadSalesContext(input) {
      let contact = {
        name: null as string | null,
        documentNumber: null as string | null,
        phoneE164: null as string | null,
        city: null as string | null,
        shalomAgency: null as string | null,
      };
      if (input.contactId) {
        const withCapture = await db()
          .from("contacts")
          .select("name, document_number, phone_e164, city, shalom_agency")
          .eq("id", input.contactId)
          .eq("organization_id", input.tenant.organizationId)
          .eq("business_id", input.tenant.businessId)
          .maybeSingle();
        const data =
          withCapture.error && isMissingWhatsAppSchemaError(withCapture.error)
            ? (
                await db()
                  .from("contacts")
                  .select("name, document_number, phone_e164")
                  .eq("id", input.contactId)
                  .eq("organization_id", input.tenant.organizationId)
                  .eq("business_id", input.tenant.businessId)
                  .maybeSingle()
              ).data
            : withCapture.data;
        if (data) {
          contact = {
            name: data.name,
            documentNumber: data.document_number,
            phoneE164: data.phone_e164,
            city: "city" in data ? (data.city as string | null) : null,
            shalomAgency:
              "shalom_agency" in data
                ? (data.shalom_agency as string | null)
                : null,
          };
        }
      }

      let lead = null;
      if (input.contactId) {
        const { data: leadRow } = await db()
          .from("leads")
          .select(
            "amount, deposit_amount, payment_status, shalom_guide, shalom_key, shalom_tracking, stage_id",
          )
          .eq("contact_id", input.contactId)
          .eq("organization_id", input.tenant.organizationId)
          .eq("business_id", input.tenant.businessId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (leadRow) {
          let stageName: string | null = null;
          if (leadRow.stage_id) {
            const { data: stage } = await db()
              .from("pipeline_stages")
              .select("name")
              .eq("id", leadRow.stage_id)
              .eq("organization_id", input.tenant.organizationId)
              .eq("business_id", input.tenant.businessId)
              .maybeSingle();
            stageName = stage?.name ?? null;
          }
          lead = {
            amount: coerceLeadAmount(leadRow.amount),
            depositAmount: coerceLeadAmount(leadRow.deposit_amount),
            paymentStatus: leadRow.payment_status,
            shalomGuide: leadRow.shalom_guide,
            shalomKey: leadRow.shalom_key,
            shalomTracking: leadRow.shalom_tracking,
            stageName,
          };
        }
      }

      const loaded = await loadFlowSteps(db(), input.tenant, false);
      const texts =
        loaded?.steps
          .map((step) => step.body_text?.trim() ?? "")
          .filter(Boolean) ?? [];

      const paymentAccounts = await loadPaymentAccounts(db(), input.tenant);

      return {
        contact,
        lead,
        flow: texts.length > 0 ? flowKnowledgeFromTexts(texts) : null,
        paymentAccounts,
      };
    },

    async listConversationTurns(input) {
      const { data, error } = await db()
        .from("whatsapp_messages")
        .select("direction, message_type, body_text")
        .eq("conversation_id", input.conversationId)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId)
        .order("created_at", { ascending: true });
      if (error || !data) return [];
      return data.map((row) => ({
        direction: row.direction as "inbound" | "outbound",
        messageType: row.message_type,
        bodyText: row.body_text,
      }));
    },

    async loadTrustMedia(tenant) {
      const loaded = await loadFlowSteps(db(), tenant, false);
      if (!loaded) return [];
      const mediaByStep = await loadFlowStepMediaRows(db(), tenant, loaded.flowId);
      const ordered = orderTrustMediaForSend(
        loaded.steps.map((step) => ({
          id: step.id,
          position: step.position,
          bodyText: step.body_text,
          mediaKind: step.media_kind,
          mediaPath: step.media_path,
          mediaMime: step.media_mime,
          files: mediaByStep.get(step.id) ?? [],
        })),
      );
      const files: TrustMediaFile[] = [];
      for (const item of ordered) {
        const { data, error } = await db()
          .storage.from(MESSAGE_FLOW_MEDIA_BUCKET)
          .download(item.path);
        if (error || !data) continue;
        const buffer = new Uint8Array(await data.arrayBuffer());
        files.push({
          kind: item.kind,
          mime: item.mime,
          filename: item.filename,
          caption: item.caption,
          bytes: buffer,
        });
      }
      return files;
    },

    async listFollowUpConversations(now) {
      const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const { data: conversations, error } = await db()
        .from("whatsapp_conversations")
        .select("*")
        .gte("last_message_at", since);
      if (error || !conversations) return [];

      const result: FollowUpConversation[] = [];
      for (const row of conversations) {
        const { data: messages } = await db()
          .from("whatsapp_messages")
          .select("direction, message_type, status, created_at")
          .eq("conversation_id", row.id)
          .eq("organization_id", row.organization_id)
          .eq("business_id", row.business_id)
          .order("created_at", { ascending: true });
        result.push({
          conversation: conversationFromRow(row),
          tenant: {
            organizationId: row.organization_id,
            businessId: row.business_id,
          },
          messages: (messages ?? []).map((message) => ({
            direction: message.direction as "inbound" | "outbound",
            messageType: message.message_type,
            status: message.status,
            createdAt: message.created_at,
          })),
        });
      }
      return result;
    },

    async updateConversationAfterReply(input) {
      await db()
        .from("whatsapp_conversations")
        .update({
          active_flow_id: input.activeFlowId,
          next_flow_step_index: input.nextFlowStepIndex,
          last_message_preview: input.preview.slice(0, 180),
          last_message_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", input.conversationId)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId);
    },

    async insertOutboundMessage(input) {
      await db().from("whatsapp_messages").insert({
        organization_id: input.tenant.organizationId,
        business_id: input.tenant.businessId,
        conversation_id: input.conversation.id,
        contact_id: input.conversation.contactId,
        direction: "outbound",
        provider_message_id: input.providerMessageId,
        message_type: input.messageType ?? "text",
        body_text: input.bodyText,
        status: input.status,
        error_message: input.errorMessage,
      });
    },

    async updateMessageStatus(input: {
      providerMessageId: string;
      status: WhatsAppMessageStatus;
    }) {
      await db()
        .from("whatsapp_messages")
        .update({ status: input.status })
        .eq("provider_message_id", input.providerMessageId);
    },

    async saveSaleCapture(input: {
      tenant: WhatsAppTenant;
      contactId: string;
      facts: SaleCaptureFacts;
    }) {
      const documentNumber = documentFromSaleFacts(input.facts.dni);
      const phone = phoneFromSaleFacts(input.facts.phone);
      const city = tidySaleText(input.facts.city);
      const agency = tidySaleText(input.facts.agency);
      const now = new Date().toISOString();

      const contactPatch: {
        name: string;
        document_number: string | null;
        city: string | null;
        shalom_agency: string | null;
        updated_at: string;
        phone_e164?: string;
      } = {
        name: input.facts.name,
        document_number: documentNumber,
        city,
        shalom_agency: agency,
        updated_at: now,
      };
      if (phone) contactPatch.phone_e164 = phone;

      const { error: contactError } = await db()
        .from("contacts")
        .update(contactPatch)
        .eq("id", input.contactId)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId);

      if (contactError) {
        if (isMissingWhatsAppSchemaError(contactError)) {
          return { leadId: null };
        }
        throw contactError;
      }

      const { data: existingLead } = await db()
        .from("leads")
        .select("id, deposit_amount, payment_status")
        .eq("contact_id", input.contactId)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingLead) {
        const patch: {
          title: string;
          updated_at: string;
          deposit_amount?: number;
        } = {
          title: saleTitleFromFacts(input.facts),
          updated_at: now,
        };
        if (existingLead.deposit_amount == null) {
          patch.deposit_amount = DEFAULT_SALE_DEPOSIT_SOLES;
        }
        await db()
          .from("leads")
          .update(patch)
          .eq("id", existingLead.id)
          .eq("organization_id", input.tenant.organizationId)
          .eq("business_id", input.tenant.businessId);
        return { leadId: existingLead.id };
      }

      const placement = await loadSalePlacement(db(), input.tenant);
      if (!placement) return { leadId: null };

      const { data: created, error: leadError } = await db()
        .from("leads")
        .insert({
          organization_id: input.tenant.organizationId,
          business_id: input.tenant.businessId,
          contact_id: input.contactId,
          pipeline_id: placement.pipelineId,
          stage_id: placement.stageId,
          title: saleTitleFromFacts(input.facts),
          deposit_amount: DEFAULT_SALE_DEPOSIT_SOLES,
          payment_status: "pendiente_adelanto",
        })
        .select("id")
        .maybeSingle();

      if (leadError || !created) {
        return { leadId: null };
      }
      return { leadId: created.id };
    },

    async saveInboundMessageMedia(input: {
      tenant: WhatsAppTenant;
      messageId: string;
      mediaPath: string;
      mediaMime: string;
      bytes: Uint8Array;
    }) {
      const { error: uploadError } = await db()
        .storage.from(WHATSAPP_INBOUND_MEDIA_BUCKET)
        .upload(input.mediaPath, input.bytes, {
          contentType: input.mediaMime,
          upsert: true,
        });
      if (uploadError) return;

      const { error } = await db()
        .from("whatsapp_messages")
        .update({
          media_path: input.mediaPath,
          media_mime: input.mediaMime,
        })
        .eq("id", input.messageId)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId);
      if (error && !isMissingWhatsAppSchemaError(error)) {
        throw error;
      }
    },

    async attachPaymentProof(input: {
      tenant: WhatsAppTenant;
      contactId: string | null;
      conversationId: string;
      mediaPath: string | null;
    }) {
      let contactId = input.contactId;
      if (!contactId) {
        const { data: conversation } = await db()
          .from("whatsapp_conversations")
          .select("contact_id")
          .eq("id", input.conversationId)
          .eq("organization_id", input.tenant.organizationId)
          .eq("business_id", input.tenant.businessId)
          .maybeSingle();
        contactId = conversation?.contact_id ?? null;
      }
      if (!contactId) return;

      let mediaPath = input.mediaPath;
      if (!mediaPath) {
        const { data: latestImage } = await db()
          .from("whatsapp_messages")
          .select("media_path")
          .eq("conversation_id", input.conversationId)
          .eq("organization_id", input.tenant.organizationId)
          .eq("business_id", input.tenant.businessId)
          .eq("direction", "inbound")
          .not("media_path", "is", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        mediaPath = latestImage?.media_path ?? null;
      }
      if (!mediaPath) return;

      const { data: lead } = await db()
        .from("leads")
        .select("id, payment_status")
        .eq("contact_id", contactId)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!lead) return;

      const { error } = await db()
        .from("leads")
        .update({
          payment_proof_path: mediaPath,
          updated_at: new Date().toISOString(),
        })
        .eq("id", lead.id)
        .eq("organization_id", input.tenant.organizationId)
        .eq("business_id", input.tenant.businessId);
      if (error && !isMissingWhatsAppSchemaError(error)) {
        throw error;
      }
    },
  };
}

async function loadSalePlacement(
  client: AdminClient,
  tenant: WhatsAppTenant,
): Promise<{ pipelineId: string; stageId: string } | null> {
  const { data: pipeline } = await client
    .from("pipelines")
    .select("id")
    .eq("organization_id", tenant.organizationId)
    .eq("business_id", tenant.businessId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!pipeline) return null;

  const { data: preferred } = await client
    .from("pipeline_stages")
    .select("id")
    .eq("organization_id", tenant.organizationId)
    .eq("business_id", tenant.businessId)
    .eq("pipeline_id", pipeline.id)
    .eq("name", SALE_CAPTURE_STAGE_NAME)
    .maybeSingle();
  if (preferred) {
    return { pipelineId: pipeline.id, stageId: preferred.id };
  }

  const { data: firstStage } = await client
    .from("pipeline_stages")
    .select("id")
    .eq("organization_id", tenant.organizationId)
    .eq("business_id", tenant.businessId)
    .eq("pipeline_id", pipeline.id)
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!firstStage) return null;
  return { pipelineId: pipeline.id, stageId: firstStage.id };
}

type FlowStepRow = {
  id: string;
  position: number;
  body_text: string | null;
  media_kind: string | null;
  media_path: string | null;
  media_mime: string | null;
};

type FlowStepMediaRow = {
  step_id: string;
  position: number;
  media_kind: string;
  media_path: string;
  media_mime: string | null;
};

async function loadFlowStepMediaRows(
  client: AdminClient,
  tenant: WhatsAppTenant,
  flowId: string,
): Promise<
  Map<
    string,
    Array<{
      position: number;
      kind: string;
      path: string;
      mime: string | null;
    }>
  >
> {
  const { data, error } = await client
    .from("message_flow_step_media")
    .select("step_id, position, media_kind, media_path, media_mime")
    .eq("organization_id", tenant.organizationId)
    .eq("business_id", tenant.businessId)
    .eq("flow_id", flowId)
    .order("position", { ascending: true });

  const byStep = new Map<
    string,
    Array<{
      position: number;
      kind: string;
      path: string;
      mime: string | null;
    }>
  >();
  if (error) {
    if (isMissingFlowsSchemaError(error)) return byStep;
    return byStep;
  }
  for (const row of (data ?? []) as FlowStepMediaRow[]) {
    const list = byStep.get(row.step_id) ?? [];
    list.push({
      position: row.position,
      kind: row.media_kind,
      path: row.media_path,
      mime: row.media_mime,
    });
    byStep.set(row.step_id, list);
  }
  return byStep;
}

async function loadPaymentAccounts(
  client: AdminClient,
  tenant: WhatsAppTenant,
): Promise<PaymentAccountDetails[]> {
  const { data, error } = await client
    .from("business_payment_accounts")
    .select("method, holder_name, account_number, cci")
    .eq("organization_id", tenant.organizationId)
    .eq("business_id", tenant.businessId);
  if (error) {
    if (isMissingPaymentAccountsSchemaError(error)) return [];
    throw error;
  }
  return (data ?? [])
    .filter((row) => isPaymentMethodId(row.method))
    .map((row) => ({
      method: row.method,
      holderName: row.holder_name,
      accountNumber: row.account_number,
      cci: row.cci,
    }));
}

async function loadFlowSteps(
  client: AdminClient,
  tenant: WhatsAppTenant,
  activeOnly: boolean,
): Promise<{ flowId: string; steps: FlowStepRow[] } | null> {
  const flowQuery = client
    .from("message_flows")
    .select("id")
    .eq("organization_id", tenant.organizationId)
    .eq("business_id", tenant.businessId);

  const { data: flow, error } = activeOnly
    ? await flowQuery.eq("is_active", true).maybeSingle()
    : await flowQuery.eq("is_active", true).maybeSingle();

  let flowId = flow?.id ?? null;
  if (!activeOnly && !flowId) {
    const { data: anyFlow } = await client
      .from("message_flows")
      .select("id")
      .eq("organization_id", tenant.organizationId)
      .eq("business_id", tenant.businessId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    flowId = anyFlow?.id ?? null;
  }

  if (error || !flowId) return null;

  const { data: steps, error: stepsError } = await client
    .from("message_flow_steps")
    .select("id, position, body_text, media_kind, media_path, media_mime")
    .eq("organization_id", tenant.organizationId)
    .eq("business_id", tenant.businessId)
    .eq("flow_id", flowId)
    .order("position", { ascending: true });

  if (stepsError) return null;
  return { flowId, steps: (steps ?? []) as FlowStepRow[] };
}
