import type { WhatsAppMessageStatus } from "@/types/database";
import type { FlowStepForReply } from "./flow-reply";
import type { PaymentAccountDetails } from "@/lib/payments/accounts";
import { flowKnowledgeFromTexts } from "./sales-reply";
import type {
  SaleCaptureFacts,
  SalesContactContext,
  SalesLeadContext,
  SalesTurn,
} from "./sales-reply";
import {
  DEFAULT_SALE_DEPOSIT_SOLES,
  documentFromSaleFacts,
  phoneFromSaleFacts,
  saleTitleFromFacts,
  tidySaleText,
} from "./sale-capture";
import type {
  FollowUpConversation,
  InsertInboundResult,
  TrustMediaFile,
  WhatsAppConversationRecord,
  WhatsAppTenant,
  WhatsAppWebhookStore,
} from "./store";

type MemoryMessage = {
  id?: string;
  providerMessageId: string | null;
  direction: "inbound" | "outbound";
  bodyText: string | null;
  status: WhatsAppMessageStatus;
  conversationId: string;
  messageType: string;
  createdAt: string;
  mediaPath?: string | null;
  mediaMime?: string | null;
};

export type MemoryLead = {
  id: string;
  contactId: string;
  organizationId: string;
  businessId: string;
  title: string;
  depositAmount: number | null;
  paymentStatus: string | null;
  paymentProofPath: string | null;
  stageName: string | null;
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
    city: string | null;
    shalomAgency: string | null;
    organizationId: string;
    businessId: string;
  }> = [];
  leads: MemoryLead[] = [];
  leadByContact = new Map<string, SalesLeadContext>();
  paymentAccounts: PaymentAccountDetails[] = [];
  trustMedia: TrustMediaFile[] = [];
  shalomJobs: Array<{ leadId: string }> = [];
  storedMedia = new Map<string, { bytes: Uint8Array; mime: string }>();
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
      city: null,
      shalomAgency: null,
      organizationId: input.tenant.organizationId,
      businessId: input.tenant.businessId,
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
    const messageId = `msg-${this.messages.length + 1}`;
    this.messages.push({
      id: messageId,
      providerMessageId: input.providerMessageId,
      direction: "inbound",
      bodyText: input.bodyText,
      status: "received",
      conversationId: input.conversation.id,
      messageType: input.messageType,
      createdAt: this.nowIso(),
      mediaPath: null,
      mediaMime: null,
    });
    return {
      inserted: true,
      conversation: input.conversation,
      messageId,
    };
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
        city: contactRow?.city ?? null,
        shalomAgency: contactRow?.shalomAgency ?? null,
      },
      lead: input.contactId
        ? (this.leadContextFor(input.contactId) ??
          this.leadByContact.get(input.contactId) ??
          null)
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
      id: `msg-${this.messages.length + 1}`,
      providerMessageId: input.providerMessageId,
      direction: "outbound",
      bodyText: input.bodyText,
      status: input.status,
      conversationId: input.conversation.id,
      messageType: input.messageType ?? "text",
      createdAt: this.nowIso(),
      mediaPath: null,
      mediaMime: null,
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

  private leadContextFor(contactId: string): SalesLeadContext | null {
    const lead = [...this.leads]
      .reverse()
      .find((row) => row.contactId === contactId);
    if (!lead) return null;
    return {
      amount: null,
      depositAmount: lead.depositAmount,
      paymentStatus: lead.paymentStatus,
      shalomGuide: null,
      shalomKey: null,
      shalomTracking: null,
      stageName: lead.stageName,
    };
  }

  async saveSaleCapture(input: {
    tenant: WhatsAppTenant;
    contactId: string;
    facts: SaleCaptureFacts;
  }): Promise<{ leadId: string | null }> {
    const contact = this.contacts.find(
      (row) =>
        row.id === input.contactId &&
        row.organizationId === input.tenant.organizationId &&
        row.businessId === input.tenant.businessId,
    );
    if (!contact) return { leadId: null };

    contact.name = input.facts.name;
    contact.documentNumber = documentFromSaleFacts(input.facts.dni);
    contact.phone = phoneFromSaleFacts(input.facts.phone) ?? contact.phone;
    contact.city = tidySaleText(input.facts.city);
    contact.shalomAgency = tidySaleText(input.facts.agency);

    const existing = this.leads.find(
      (row) =>
        row.contactId === input.contactId &&
        row.organizationId === input.tenant.organizationId &&
        row.businessId === input.tenant.businessId,
    );
    if (existing) {
      existing.title = saleTitleFromFacts(input.facts);
      if (existing.depositAmount == null) {
        existing.depositAmount = DEFAULT_SALE_DEPOSIT_SOLES;
      }
      return { leadId: existing.id };
    }

    const created: MemoryLead = {
      id: `lead-${this.leads.length + 1}`,
      contactId: input.contactId,
      organizationId: input.tenant.organizationId,
      businessId: input.tenant.businessId,
      title: saleTitleFromFacts(input.facts),
      depositAmount: DEFAULT_SALE_DEPOSIT_SOLES,
      paymentStatus: "pendiente_adelanto",
      paymentProofPath: null,
      stageName: "Adelanto pendiente",
    };
    this.leads.push(created);
    return { leadId: created.id };
  }

  async saveInboundMessageMedia(input: {
    tenant: WhatsAppTenant;
    messageId: string;
    mediaPath: string;
    mediaMime: string;
    bytes: Uint8Array;
  }): Promise<void> {
    void input.tenant;
    this.storedMedia.set(input.mediaPath, {
      bytes: input.bytes,
      mime: input.mediaMime,
    });
    this.messages = this.messages.map((row) =>
      row.id === input.messageId
        ? { ...row, mediaPath: input.mediaPath, mediaMime: input.mediaMime }
        : row,
    );
  }

  async attachPaymentProof(input: {
    tenant: WhatsAppTenant;
    contactId: string | null;
    conversationId: string;
    mediaPath: string | null;
  }): Promise<void> {
    if (!input.contactId) return;
    const mediaPath =
      input.mediaPath ??
      [...this.messages]
        .reverse()
        .find(
          (row) =>
            row.conversationId === input.conversationId &&
            row.direction === "inbound" &&
            row.mediaPath,
        )?.mediaPath ??
      null;
    if (!mediaPath) return;
    const lead = this.leads.find(
      (row) =>
        row.contactId === input.contactId &&
        row.organizationId === input.tenant.organizationId &&
        row.businessId === input.tenant.businessId,
    );
    if (!lead) return;
    lead.paymentProofPath = mediaPath;
  }
}
