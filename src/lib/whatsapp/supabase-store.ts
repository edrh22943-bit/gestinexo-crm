import "server-only";

import type { WhatsAppMessageStatus } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingWhatsAppSchemaError } from "./schema";
import type { FlowStepForReply } from "./flow-reply";
import type {
  InsertInboundResult,
  WhatsAppConversationRecord,
  WhatsAppWebhookStore,
} from "./store";
import {
  formatWhatsAppWebhookId,
  logWhatsAppWebhook,
} from "./webhook-log";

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
      const phoneNumberId = formatWhatsAppWebhookId(input.phoneNumberId);
      const configuredPhoneNumberId = formatWhatsAppWebhookId(
        input.configuredPhoneNumberId,
      );
      logWhatsAppWebhook(
        `resolveTenant start phone_number_id=${phoneNumberId} configured_phone_number_id=${configuredPhoneNumberId} configured_matches=${
          !input.configuredPhoneNumberId ||
          input.phoneNumberId === input.configuredPhoneNumberId
        }`,
      );

      if (
        input.configuredPhoneNumberId &&
        input.phoneNumberId !== input.configuredPhoneNumberId
      ) {
        logWhatsAppWebhook(
          `resolveTenant null reason=phone_number_id_mismatch phone_number_id=${phoneNumberId} configured_phone_number_id=${configuredPhoneNumberId} tenant_resolved=false`,
        );
        return null;
      }

      const { data: existing, error } = await db()
        .from("whatsapp_connections")
        .select("organization_id, business_id")
        .eq("phone_number_id", input.phoneNumberId)
        .maybeSingle();

      if (error) {
        if (isMissingWhatsAppSchemaError(error)) {
          logWhatsAppWebhook(
            `resolveTenant null reason=schema_missing phone_number_id=${phoneNumberId} tenant_resolved=false`,
          );
          return null;
        }
        throw error;
      }

      if (existing) {
        logWhatsAppWebhook(
          `resolveTenant ok phone_number_id=${phoneNumberId} tenant_resolved=true`,
        );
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
        logWhatsAppWebhook(
          `resolveTenant null reason=no_unique_business phone_number_id=${phoneNumberId} businesses=${businesses?.length ?? 0} tenant_resolved=false`,
        );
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
        if (!raced) {
          logWhatsAppWebhook(
            `resolveTenant null reason=connection_insert_failed phone_number_id=${phoneNumberId} tenant_resolved=false`,
          );
          return null;
        }
        logWhatsAppWebhook(
          `resolveTenant ok phone_number_id=${phoneNumberId} tenant_resolved=true`,
        );
        return {
          organizationId: raced.organization_id,
          businessId: raced.business_id,
        };
      }

      logWhatsAppWebhook(
        `resolveTenant ok phone_number_id=${phoneNumberId} tenant_resolved=true auto_bound=true`,
      );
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
      const { error } = await db().from("whatsapp_messages").insert({
        organization_id: input.tenant.organizationId,
        business_id: input.tenant.businessId,
        conversation_id: input.conversation.id,
        contact_id: input.conversation.contactId,
        direction: "inbound",
        provider_message_id: input.providerMessageId,
        message_type: input.messageType,
        body_text: input.bodyText,
        status: "received",
      });

      if (error) {
        if (error.code === "23505") {
          return { inserted: false, reason: "duplicate" };
        }
        throw error;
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

      return { inserted: true, conversation: input.conversation };
    },

    async loadActiveFlow(tenant) {
      const { data: flow, error } = await db()
        .from("message_flows")
        .select("id")
        .eq("organization_id", tenant.organizationId)
        .eq("business_id", tenant.businessId)
        .eq("is_active", true)
        .maybeSingle();

      if (error || !flow) return null;

      const { data: steps, error: stepsError } = await db()
        .from("message_flow_steps")
        .select("position, body_text")
        .eq("organization_id", tenant.organizationId)
        .eq("business_id", tenant.businessId)
        .eq("flow_id", flow.id)
        .order("position", { ascending: true });

      if (stepsError) return null;

      return {
        flowId: flow.id,
        steps: (steps ?? []) as FlowStepForReply[],
      };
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
        message_type: "text",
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
  };
}
