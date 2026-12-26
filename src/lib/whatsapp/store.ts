import type { FlowStepForReply } from "./flow-reply";
import type { WhatsAppMessageStatus } from "@/types/database";

export type WhatsAppTenant = {
  organizationId: string;
  businessId: string;
};

export type WhatsAppConversationRecord = {
  id: string;
  organizationId: string;
  businessId: string;
  contactId: string | null;
  customerWaId: string;
  customerPhoneE164: string | null;
  customerName: string | null;
  activeFlowId: string | null;
  nextFlowStepIndex: number;
};

export type InsertInboundResult =
  | { inserted: true; conversation: WhatsAppConversationRecord }
  | { inserted: false; reason: "duplicate" };

export type WhatsAppWebhookStore = {
  resolveTenant(input: {
    phoneNumberId: string;
    displayPhoneNumber: string | null;
    configuredPhoneNumberId: string | null;
  }): Promise<WhatsAppTenant | null>;

  findMessageByProviderId(providerMessageId: string): Promise<boolean>;

  upsertContact(input: {
    tenant: WhatsAppTenant;
    phoneE164: string | null;
    waId: string;
    name: string | null;
  }): Promise<{ contactId: string | null }>;

  upsertConversation(input: {
    tenant: WhatsAppTenant;
    contactId: string | null;
    customerWaId: string;
    customerPhoneE164: string | null;
    customerName: string | null;
  }): Promise<WhatsAppConversationRecord>;

  insertInboundMessage(input: {
    tenant: WhatsAppTenant;
    conversation: WhatsAppConversationRecord;
    providerMessageId: string;
    messageType: string;
    bodyText: string | null;
  }): Promise<InsertInboundResult>;

  loadActiveFlow(tenant: WhatsAppTenant): Promise<{
    flowId: string;
    steps: FlowStepForReply[];
  } | null>;

  updateConversationAfterReply(input: {
    conversationId: string;
    tenant: WhatsAppTenant;
    activeFlowId: string | null;
    nextFlowStepIndex: number;
    preview: string;
  }): Promise<void>;

  insertOutboundMessage(input: {
    tenant: WhatsAppTenant;
    conversation: WhatsAppConversationRecord;
    bodyText: string;
    providerMessageId: string | null;
    status: WhatsAppMessageStatus;
    errorMessage: string | null;
  }): Promise<void>;

  updateMessageStatus(input: {
    providerMessageId: string;
    status: WhatsAppMessageStatus;
  }): Promise<void>;
};
