import {
  canAccessBusinessRow,
  isBusinessMember,
  type Membership,
} from "./policy";

export type ContactRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  name: string;
  phone_e164: string | null;
};

export type LeadRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  contact_id: string;
  title: string;
};

export type MessageFlowRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  name: string;
};

export type MessageFlowStepRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  flow_id: string;
  position: number;
  body_text: string | null;
};

export type MessageFlowStepMediaRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  flow_id: string;
  step_id: string;
  position: number;
  media_path: string;
};

export type WhatsAppConversationRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  customer_wa_id: string;
};

export type WhatsAppMessageRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  conversation_id: string;
  body_text: string | null;
};

export type PaymentAccountRecord = {
  id: string;
  organization_id: string;
  business_id: string;
  method: string;
  holder_name: string | null;
  account_number: string | null;
};

/**
 * In-memory store that applies the same membership gate as Postgres RLS.
 * Demonstrates Negocio A cannot read/modify Negocio B.
 */
export class TenantMemoryStore {
  private memberships: Membership[] = [];
  private contacts = new Map<string, ContactRecord>();
  private leads = new Map<string, LeadRecord>();
  private flows = new Map<string, MessageFlowRecord>();
  private flowSteps = new Map<string, MessageFlowStepRecord>();
  private flowStepMedia = new Map<string, MessageFlowStepMediaRecord>();
  private conversations = new Map<string, WhatsAppConversationRecord>();
  private whatsappMessages = new Map<string, WhatsAppMessageRecord>();
  private paymentAccounts = new Map<string, PaymentAccountRecord>();

  seedMembership(membership: Membership): void {
    this.memberships.push(membership);
  }

  listContacts(authUserId: string): ContactRecord[] {
    return [...this.contacts.values()].filter((row) =>
      canAccessBusinessRow(this.memberships, authUserId, row),
    );
  }

  getContact(authUserId: string, id: string): ContactRecord | null {
    const row = this.contacts.get(id);
    if (!row) return null;
    return canAccessBusinessRow(this.memberships, authUserId, row) ? row : null;
  }

  insertContact(
    authUserId: string,
    row: ContactRecord,
  ): { ok: true; row: ContactRecord } | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.contacts.set(row.id, row);
    return { ok: true, row };
  }

  updateContact(
    authUserId: string,
    id: string,
    patch: Partial<Pick<ContactRecord, "name" | "phone_e164">>,
  ): { ok: true; row: ContactRecord } | { ok: false; reason: "rls_denied" | "not_found" } {
    const existing = this.contacts.get(id);
    if (!existing) return { ok: false, reason: "not_found" };
    if (!canAccessBusinessRow(this.memberships, authUserId, existing)) {
      return { ok: false, reason: "rls_denied" };
    }
    const next = { ...existing, ...patch };
    if (!canAccessBusinessRow(this.memberships, authUserId, next)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.contacts.set(id, next);
    return { ok: true, row: next };
  }

  deleteContact(
    authUserId: string,
    id: string,
  ): { ok: true } | { ok: false; reason: "rls_denied" | "not_found" } {
    const existing = this.contacts.get(id);
    if (!existing) return { ok: false, reason: "not_found" };
    if (!canAccessBusinessRow(this.memberships, authUserId, existing)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.contacts.delete(id);
    return { ok: true };
  }

  listLeads(authUserId: string): LeadRecord[] {
    return [...this.leads.values()].filter((row) =>
      canAccessBusinessRow(this.memberships, authUserId, row),
    );
  }

  insertLead(
    authUserId: string,
    row: LeadRecord,
  ): { ok: true; row: LeadRecord } | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.leads.set(row.id, row);
    return { ok: true, row };
  }

  updateLead(
    authUserId: string,
    id: string,
    patch: Partial<Pick<LeadRecord, "title">>,
  ): { ok: true; row: LeadRecord } | { ok: false; reason: "rls_denied" | "not_found" } {
    const existing = this.leads.get(id);
    if (!existing) return { ok: false, reason: "not_found" };
    if (!canAccessBusinessRow(this.memberships, authUserId, existing)) {
      return { ok: false, reason: "rls_denied" };
    }
    const next = { ...existing, ...patch };
    this.leads.set(id, next);
    return { ok: true, row: next };
  }

  deleteLead(
    authUserId: string,
    id: string,
  ): { ok: true } | { ok: false; reason: "rls_denied" | "not_found" } {
    const existing = this.leads.get(id);
    if (!existing) return { ok: false, reason: "not_found" };
    if (!canAccessBusinessRow(this.memberships, authUserId, existing)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.leads.delete(id);
    return { ok: true };
  }

  listFlows(authUserId: string): MessageFlowRecord[] {
    return [...this.flows.values()].filter((row) =>
      canAccessBusinessRow(this.memberships, authUserId, row),
    );
  }

  getFlow(authUserId: string, id: string): MessageFlowRecord | null {
    const row = this.flows.get(id);
    if (!row) return null;
    return canAccessBusinessRow(this.memberships, authUserId, row) ? row : null;
  }

  insertFlow(
    authUserId: string,
    row: MessageFlowRecord,
  ): { ok: true; row: MessageFlowRecord } | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.flows.set(row.id, row);
    return { ok: true, row };
  }

  updateFlow(
    authUserId: string,
    id: string,
    patch: Partial<Pick<MessageFlowRecord, "name">>,
  ):
    | { ok: true; row: MessageFlowRecord }
    | { ok: false; reason: "rls_denied" | "not_found" } {
    const existing = this.flows.get(id);
    if (!existing) return { ok: false, reason: "not_found" };
    if (!canAccessBusinessRow(this.memberships, authUserId, existing)) {
      return { ok: false, reason: "rls_denied" };
    }
    const next = { ...existing, ...patch };
    this.flows.set(id, next);
    return { ok: true, row: next };
  }

  deleteFlow(
    authUserId: string,
    id: string,
  ): { ok: true } | { ok: false; reason: "rls_denied" | "not_found" } {
    const existing = this.flows.get(id);
    if (!existing) return { ok: false, reason: "not_found" };
    if (!canAccessBusinessRow(this.memberships, authUserId, existing)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.flows.delete(id);
    for (const [stepId, step] of this.flowSteps) {
      if (step.flow_id === id) this.flowSteps.delete(stepId);
    }
    for (const [mediaId, media] of this.flowStepMedia) {
      if (media.flow_id === id) this.flowStepMedia.delete(mediaId);
    }
    return { ok: true };
  }

  listFlowSteps(authUserId: string, flowId: string): MessageFlowStepRecord[] {
    return [...this.flowSteps.values()]
      .filter(
        (row) =>
          row.flow_id === flowId &&
          canAccessBusinessRow(this.memberships, authUserId, row),
      )
      .sort((a, b) => a.position - b.position);
  }

  listConversations(authUserId: string): WhatsAppConversationRecord[] {
    return [...this.conversations.values()].filter((row) =>
      canAccessBusinessRow(this.memberships, authUserId, row),
    );
  }

  getConversation(
    authUserId: string,
    id: string,
  ): WhatsAppConversationRecord | null {
    const row = this.conversations.get(id);
    if (!row) return null;
    return canAccessBusinessRow(this.memberships, authUserId, row) ? row : null;
  }

  insertConversation(
    authUserId: string,
    row: WhatsAppConversationRecord,
  ):
    | { ok: true; row: WhatsAppConversationRecord }
    | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.conversations.set(row.id, row);
    return { ok: true, row };
  }

  listWhatsAppMessages(
    authUserId: string,
    conversationId: string,
  ): WhatsAppMessageRecord[] {
    return [...this.whatsappMessages.values()].filter(
      (row) =>
        row.conversation_id === conversationId &&
        canAccessBusinessRow(this.memberships, authUserId, row),
    );
  }

  insertWhatsAppMessage(
    authUserId: string,
    row: WhatsAppMessageRecord,
  ):
    | { ok: true; row: WhatsAppMessageRecord }
    | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.whatsappMessages.set(row.id, row);
    return { ok: true, row };
  }

  insertFlowStep(
    authUserId: string,
    row: MessageFlowStepRecord,
  ):
    | { ok: true; row: MessageFlowStepRecord }
    | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.flowSteps.set(row.id, row);
    return { ok: true, row };
  }

  listFlowStepMedia(
    authUserId: string,
    stepId: string,
  ): MessageFlowStepMediaRecord[] {
    return [...this.flowStepMedia.values()]
      .filter(
        (row) =>
          row.step_id === stepId &&
          canAccessBusinessRow(this.memberships, authUserId, row),
      )
      .sort((a, b) => a.position - b.position);
  }

  insertFlowStepMedia(
    authUserId: string,
    row: MessageFlowStepMediaRecord,
  ):
    | { ok: true; row: MessageFlowStepMediaRecord }
    | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.flowStepMedia.set(row.id, row);
    return { ok: true, row };
  }

  listPaymentAccounts(authUserId: string): PaymentAccountRecord[] {
    return [...this.paymentAccounts.values()].filter((row) =>
      canAccessBusinessRow(this.memberships, authUserId, row),
    );
  }

  insertPaymentAccount(
    authUserId: string,
    row: PaymentAccountRecord,
  ):
    | { ok: true; row: PaymentAccountRecord }
    | { ok: false; reason: "rls_denied" } {
    if (!canAccessBusinessRow(this.memberships, authUserId, row)) {
      return { ok: false, reason: "rls_denied" };
    }
    this.paymentAccounts.set(row.id, row);
    return { ok: true, row };
  }

  /** Seed without RLS (simulates service-role / migration seed). */
  seedContactAsAdmin(row: ContactRecord): void {
    this.contacts.set(row.id, row);
  }

  seedLeadAsAdmin(row: LeadRecord): void {
    this.leads.set(row.id, row);
  }

  seedFlowAsAdmin(row: MessageFlowRecord): void {
    this.flows.set(row.id, row);
  }

  seedFlowStepAsAdmin(row: MessageFlowStepRecord): void {
    this.flowSteps.set(row.id, row);
  }

  seedFlowStepMediaAsAdmin(row: MessageFlowStepMediaRecord): void {
    this.flowStepMedia.set(row.id, row);
  }

  seedConversationAsAdmin(row: WhatsAppConversationRecord): void {
    this.conversations.set(row.id, row);
  }

  seedWhatsAppMessageAsAdmin(row: WhatsAppMessageRecord): void {
    this.whatsappMessages.set(row.id, row);
  }

  seedPaymentAccountAsAdmin(row: PaymentAccountRecord): void {
    this.paymentAccounts.set(row.id, row);
  }

  isMember(
    authUserId: string,
    organizationId: string,
    businessId: string,
  ): boolean {
    return isBusinessMember(
      this.memberships,
      authUserId,
      organizationId,
      businessId,
    );
  }
}
