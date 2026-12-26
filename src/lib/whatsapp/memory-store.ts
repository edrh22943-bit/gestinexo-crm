import type { WhatsAppMessageStatus } from "@/types/database";
import type { FlowStepForReply } from "./flow-reply";
import type {
  InsertInboundResult,
  WhatsAppConversationRecord,
  WhatsAppTenant,
  WhatsAppWebhookStore,
} from "./store";

type MemoryMessage = {
  providerMessageId: string | null;
  direction: "inbound" | "outbound";
  bodyText: string | null;
  status: WhatsAppMessageStatus;
  conversationId: string;
};

/**
 * In-memory webhook store for tests. Never talks to Supabase or Meta.
 */
export class MemoryWhatsAppStore implements WhatsAppWebhookStore {
  tenant: WhatsAppTenant | null = {
    organizationId: "org-a",
    businessId: "biz-a",
  };
  boundPhoneNumberId: string | null = "phone-1";
  activeFlow: { flowId: string; steps: FlowStepForReply[] } | null = null;
  conversations = new Map<string, WhatsAppConversationRecord>();
  messages: MemoryMessage[] = [];
  contacts: Array<{ id: string; phone: string | null; name: string | null }> =
    [];

  async resolveTenant(input: {
    phoneNumberId: string;
    displayPhoneNumber: string | null;
    configuredPhoneNumberId: string | null;
  }): Promise<WhatsAppTenant | null> {
    if (
      input.configuredPhoneNumberId &&
      input.phoneNumberId !== input.configuredPhoneNumberId
    ) {
      return null;
    }
    if (
      this.boundPhoneNumberId &&
      input.phoneNumberId !== this.boundPhoneNumberId
    ) {
      return null;
    }
    return this.tenant;
  }

  async findMessageByProviderId(providerMessageId: string): Promise<boolean> {
    return this.messages.some(
      (row) => row.providerMessageId === providerMessageId,
    );
  }

  async upsertContact(input: {
    tenant: WhatsAppTenant;
    phoneE164: string | null;
    waId: string;
    name: string | null;
  }): Promise<{ contactId: string | null }> {
    const existing = this.contacts.find(
      (row) => row.phone && row.phone === input.phoneE164,
    );
    if (existing) return { contactId: existing.id };
    const id = `contact-${this.contacts.length + 1}`;
    this.contacts.push({
      id,
      phone: input.phoneE164,
      name: input.name,
    });
    return { contactId: id };
  }

  async upsertConversation(input: {
    tenant: WhatsAppTenant;
    contactId: string | null;
    customerWaId: string;
    customerPhoneE164: string | null;
    customerName: string | null;
  }): Promise<WhatsAppConversationRecord> {
    const existing = this.conversations.get(input.customerWaId);
    if (existing) {
      const next = {
        ...existing,
        contactId: input.contactId ?? existing.contactId,
        customerName: input.customerName ?? existing.customerName,
        customerPhoneE164: input.customerPhoneE164 ?? existing.customerPhoneE164,
      };
      this.conversations.set(input.customerWaId, next);
      return next;
    }
    const created: WhatsAppConversationRecord = {
      id: `conv-${this.conversations.size + 1}`,
      organizationId: input.tenant.organizationId,
      businessId: input.tenant.businessId,
      contactId: input.contactId,
      customerWaId: input.customerWaId,
      customerPhoneE164: input.customerPhoneE164,
      customerName: input.customerName,
      activeFlowId: null,
      nextFlowStepIndex: 0,
    };
    this.conversations.set(input.customerWaId, created);
    return created;
  }

  async insertInboundMessage(input: {
    tenant: WhatsAppTenant;
    conversation: WhatsAppConversationRecord;
    providerMessageId: string;
    messageType: string;
    bodyText: string | null;
  }): Promise<InsertInboundResult> {
    if (await this.findMessageByProviderId(input.providerMessageId)) {
      return { inserted: false, reason: "duplicate" };
    }
    this.messages.push({
      providerMessageId: input.providerMessageId,
      direction: "inbound",
      bodyText: input.bodyText,
      status: "received",
      conversationId: input.conversation.id,
    });
    return { inserted: true, conversation: input.conversation };
  }

  async loadActiveFlow(): Promise<{
    flowId: string;
    steps: FlowStepForReply[];
  } | null> {
    return this.activeFlow;
  }

  async updateConversationAfterReply(input: {
    conversationId: string;
    tenant: WhatsAppTenant;
    activeFlowId: string | null;
    nextFlowStepIndex: number;
    preview: string;
  }): Promise<void> {
    for (const [key, conv] of this.conversations) {
      if (conv.id === input.conversationId) {
        this.conversations.set(key, {
          ...conv,
          activeFlowId: input.activeFlowId,
          nextFlowStepIndex: input.nextFlowStepIndex,
        });
      }
    }
  }

  async insertOutboundMessage(input: {
    tenant: WhatsAppTenant;
    conversation: WhatsAppConversationRecord;
    bodyText: string;
    providerMessageId: string | null;
    status: WhatsAppMessageStatus;
    errorMessage: string | null;
  }): Promise<void> {
    this.messages.push({
      providerMessageId: input.providerMessageId,
      direction: "outbound",
      bodyText: input.bodyText,
      status: input.status,
      conversationId: input.conversation.id,
    });
  }

  async updateMessageStatus(input: {
    providerMessageId: string;
    status: WhatsAppMessageStatus;
  }): Promise<void> {
    this.messages = this.messages.map((row) =>
      row.providerMessageId === input.providerMessageId
        ? { ...row, status: input.status }
        : row,
    );
  }
}
