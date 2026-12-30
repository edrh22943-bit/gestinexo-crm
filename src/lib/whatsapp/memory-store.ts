import type { WhatsAppMessageStatus } from "@/types/database";
import type { FlowStepForReply } from "./flow-reply";
import type { PaymentAccountDetails } from "@/lib/payments/accounts";
import { flowKnowledgeFromTexts } from "./sales-reply";
import type {
  SalesContactContext,
  SalesLeadContext,
  SalesTurn,
} from "./sales-reply";
import type {
  FollowUpConversation,
  InsertInboundResult,
  TrustMediaFile,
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
  messageType: string;
  createdAt: string;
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
  contacts: Array<{
    id: string;
    phone: string | null;
    name: string | null;
    documentNumber: string | null;
  }> = [];
  leadByContact = new Map<string, SalesLeadContext>();
  paymentAccounts: PaymentAccountDetails[] = [];
  trustMedia: TrustMediaFile[] = [];
  nowIso = () => new Date().toISOString();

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
      documentNumber: null,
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
      messageType: input.messageType,
      createdAt: this.nowIso(),
    });
    return { inserted: true, conversation: input.conversation };
  }

  async loadActiveFlow(): Promise<{
    flowId: string;
    steps: FlowStepForReply[];
  } | null> {
    return this.activeFlow;
  }

  async loadSalesContext(input: {
    tenant: WhatsAppTenant;
    contactId: string | null;
  }): Promise<{
    contact: SalesContactContext;
    lead: SalesLeadContext | null;
    flow: ReturnType<typeof flowKnowledgeFromTexts> | null;
    paymentAccounts: PaymentAccountDetails[];
  }> {
    const contactRow = this.contacts.find((row) => row.id === input.contactId);
    const texts =
      this.activeFlow?.steps
        .map((step) => step.body_text?.trim() ?? "")
        .filter(Boolean) ?? [];
    return {
      contact: {
        name: contactRow?.name ?? null,
        documentNumber: contactRow?.documentNumber ?? null,
        phoneE164: contactRow?.phone ?? null,
      },
      lead: input.contactId
        ? (this.leadByContact.get(input.contactId) ?? null)
        : null,
      flow: texts.length > 0 ? flowKnowledgeFromTexts(texts) : null,
      paymentAccounts: this.paymentAccounts,
    };
  }

  async listConversationTurns(input: {
    tenant: WhatsAppTenant;
    conversationId: string;
  }): Promise<SalesTurn[]> {
    return this.messages
      .filter((row) => row.conversationId === input.conversationId)
      .map((row) => ({
        direction: row.direction,
        messageType: row.messageType,
        bodyText: row.bodyText,
      }));
  }

  async loadTrustMedia(): Promise<TrustMediaFile[]> {
    return this.trustMedia;
  }

  async listFollowUpConversations(): Promise<FollowUpConversation[]> {
    if (!this.tenant) return [];
    const result: FollowUpConversation[] = [];
    for (const conversation of this.conversations.values()) {
      result.push({
        conversation,
        tenant: this.tenant,
        messages: this.messages
          .filter((row) => row.conversationId === conversation.id)
          .map((row) => ({
            direction: row.direction,
            messageType: row.messageType,
            status: row.status,
            createdAt: row.createdAt,
          })),
      });
    }
    return result;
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
    messageType?: string;
  }): Promise<void> {
    this.messages.push({
      providerMessageId: input.providerMessageId,
      direction: "outbound",
      bodyText: input.bodyText,
      status: input.status,
      conversationId: input.conversation.id,
      messageType: input.messageType ?? "text",
      createdAt: this.nowIso(),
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
