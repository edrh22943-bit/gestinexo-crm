import type { PaymentAccountDetails } from "@/lib/payments/accounts";
import type {
  SaleCaptureFacts,
  SalesContactContext,
  SalesFlowKnowledge,
  SalesLeadContext,
  SalesTurn,
} from "./sales-reply";
import type { FlowStepForReply } from "./flow-reply";
import type { FollowUpMessage } from "./follow-up";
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
  | {
      inserted: true;
      conversation: WhatsAppConversationRecord;
      messageId: string;
    }
  | { inserted: false; reason: "duplicate" };

export type TrustMediaFile = {
  kind: "image" | "video";
  mime: string;
  filename: string;
  caption: string | null;
  bytes: Uint8Array;
};

export type FollowUpConversation = {
  conversation: WhatsAppConversationRecord;
  tenant: WhatsAppTenant;
  messages: FollowUpMessage[];
};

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

  loadSalesContext(input: {
    tenant: WhatsAppTenant;
    contactId: string | null;
  }): Promise<{
    contact: SalesContactContext;
    lead: SalesLeadContext | null;
    flow: SalesFlowKnowledge | null;
    paymentAccounts: PaymentAccountDetails[];
  }>;

  listConversationTurns(input: {
    tenant: WhatsAppTenant;
    conversationId: string;
  }): Promise<SalesTurn[]>;

  loadTrustMedia(tenant: WhatsAppTenant): Promise<TrustMediaFile[]>;

  listFollowUpConversations(now: Date): Promise<FollowUpConversation[]>;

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
    messageType?: string;
  }): Promise<void>;

  updateMessageStatus(input: {
    providerMessageId: string;
    status: WhatsAppMessageStatus;
  }): Promise<void>;

  saveSaleCapture(input: {
    tenant: WhatsAppTenant;
    contactId: string;
    facts: SaleCaptureFacts;
  }): Promise<{ leadId: string | null }>;

  saveInboundMessageMedia(input: {
    tenant: WhatsAppTenant;
    messageId: string;
    mediaPath: string;
    mediaMime: string;
    bytes: Uint8Array;
  }): Promise<void>;

  attachPaymentProof(input: {
    tenant: WhatsAppTenant;
    contactId: string | null;
    conversationId: string;
    mediaPath: string | null;
  }): Promise<void>;
};
