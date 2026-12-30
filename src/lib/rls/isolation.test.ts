import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TenantMemoryStore } from "./memory-store";
import {
  canAccessBusinessRow,
  isBusinessMember,
  isOrgMember,
  type Membership,
} from "./policy";

const ORG_A = "org_a";
const ORG_B = "org_b";
const BIZ_A = "biz_a";
const BIZ_B = "biz_b";
const USER_A = "auth_user_a";
const USER_B = "auth_user_b";

const memberships: Membership[] = [
  { authUserId: USER_A, organizationId: ORG_A, businessId: BIZ_A },
  { authUserId: USER_B, organizationId: ORG_B, businessId: BIZ_B },
];

describe("RLS policy helpers (mirror SQL is_business_member)", () => {
  it("allows member of business A", () => {
    expect(isBusinessMember(memberships, USER_A, ORG_A, BIZ_A)).toBe(true);
  });

  it("denies user A access to business B", () => {
    expect(isBusinessMember(memberships, USER_A, ORG_B, BIZ_B)).toBe(false);
  });

  it("denies cross-org even with guessed ids", () => {
    expect(isOrgMember(memberships, USER_A, ORG_B)).toBe(false);
    expect(
      canAccessBusinessRow(memberships, USER_A, {
        organization_id: ORG_B,
        business_id: BIZ_B,
      }),
    ).toBe(false);
  });
});

describe("multi-tenant isolation: Negocio A ↛ Negocio B", () => {
  function seedStore(): TenantMemoryStore {
    const store = new TenantMemoryStore();
    store.seedMembership(memberships[0]!);
    store.seedMembership(memberships[1]!);

    store.seedContactAsAdmin({
      id: "contact_a",
      organization_id: ORG_A,
      business_id: BIZ_A,
      name: "Cliente A",
      phone_e164: "+51911111111",
    });
    store.seedContactAsAdmin({
      id: "contact_b",
      organization_id: ORG_B,
      business_id: BIZ_B,
      name: "Cliente B",
      phone_e164: "+51922222222",
    });
    store.seedLeadAsAdmin({
      id: "lead_b",
      organization_id: ORG_B,
      business_id: BIZ_B,
      contact_id: "contact_b",
      title: "Oportunidad B",
    });
    store.seedFlowAsAdmin({
      id: "flow_a",
      organization_id: ORG_A,
      business_id: BIZ_A,
      name: "Flujo A",
    });
    store.seedFlowAsAdmin({
      id: "flow_b",
      organization_id: ORG_B,
      business_id: BIZ_B,
      name: "Flujo B",
    });
    store.seedFlowStepAsAdmin({
      id: "step_b",
      organization_id: ORG_B,
      business_id: BIZ_B,
      flow_id: "flow_b",
      position: 0,
      body_text: "Mensaje B",
    });
    store.seedFlowStepMediaAsAdmin({
      id: "media_b1",
      organization_id: ORG_B,
      business_id: BIZ_B,
      flow_id: "flow_b",
      step_id: "step_b",
      position: 0,
      media_path: "org_b/biz_b/flow_b/step_b/foto1.jpg",
    });
    store.seedFlowStepMediaAsAdmin({
      id: "media_b2",
      organization_id: ORG_B,
      business_id: BIZ_B,
      flow_id: "flow_b",
      step_id: "step_b",
      position: 1,
      media_path: "org_b/biz_b/flow_b/step_b/foto2.jpg",
    });
    store.seedConversationAsAdmin({
      id: "conv_a",
      organization_id: ORG_A,
      business_id: BIZ_A,
      customer_wa_id: "51911111111",
    });
    store.seedConversationAsAdmin({
      id: "conv_b",
      organization_id: ORG_B,
      business_id: BIZ_B,
      customer_wa_id: "51922222222",
    });
    store.seedWhatsAppMessageAsAdmin({
      id: "msg_b",
      organization_id: ORG_B,
      business_id: BIZ_B,
      conversation_id: "conv_b",
      body_text: "Hola B",
    });
    store.seedPaymentAccountAsAdmin({
      id: "pay_a",
      organization_id: ORG_A,
      business_id: BIZ_A,
      method: "yape",
      holder_name: "Titular A",
      account_number: "900000001",
    });
    store.seedPaymentAccountAsAdmin({
      id: "pay_b",
      organization_id: ORG_B,
      business_id: BIZ_B,
      method: "yape",
      holder_name: "Titular B",
      account_number: "900000002",
    });
    return store;
  }

  it("user A can only list contacts of business A", () => {
    const store = seedStore();
    const rows = store.listContacts(USER_A);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe("contact_a");
  });

  it("user A cannot read contact of business B", () => {
    const store = seedStore();
    expect(store.getContact(USER_A, "contact_b")).toBeNull();
  });

  it("user A cannot insert into business B", () => {
    const store = seedStore();
    const result = store.insertContact(USER_A, {
      id: "contact_intrusion",
      organization_id: ORG_B,
      business_id: BIZ_B,
      name: "Intruso",
      phone_e164: "+51999999999",
    });
    expect(result).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.listContacts(USER_B).map((c) => c.id)).toEqual(["contact_b"]);
  });

  it("user A cannot update contact of business B", () => {
    const store = seedStore();
    const result = store.updateContact(USER_A, "contact_b", {
      name: "Hackeado",
    });
    expect(result).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.getContact(USER_B, "contact_b")?.name).toBe("Cliente B");
  });

  it("user A cannot delete contact of business B", () => {
    const store = seedStore();
    const result = store.deleteContact(USER_A, "contact_b");
    expect(result).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.getContact(USER_B, "contact_b")).not.toBeNull();
  });

  it("user A cannot read, update, or delete leads of business B", () => {
    const store = seedStore();
    expect(store.listLeads(USER_A)).toEqual([]);
    expect(store.updateLead(USER_A, "lead_b", { title: "x" })).toEqual({
      ok: false,
      reason: "rls_denied",
    });
    expect(store.deleteLead(USER_A, "lead_b")).toEqual({
      ok: false,
      reason: "rls_denied",
    });
    expect(store.listLeads(USER_B)).toHaveLength(1);
  });

  it("user A cannot insert a lead into business B", () => {
    const store = seedStore();
    expect(
      store.insertLead(USER_A, {
        id: "lead_intrusion",
        organization_id: ORG_B,
        business_id: BIZ_B,
        contact_id: "contact_b",
        title: "Intrusión",
      }),
    ).toEqual({ ok: false, reason: "rls_denied" });
  });

  it("user A can only list flows of business A", () => {
    const store = seedStore();
    const rows = store.listFlows(USER_A);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe("flow_a");
  });

  it("user A cannot read, update, or delete flows of business B", () => {
    const store = seedStore();
    expect(store.getFlow(USER_A, "flow_b")).toBeNull();
    expect(store.updateFlow(USER_A, "flow_b", { name: "Hackeado" })).toEqual({
      ok: false,
      reason: "rls_denied",
    });
    expect(store.deleteFlow(USER_A, "flow_b")).toEqual({
      ok: false,
      reason: "rls_denied",
    });
    expect(store.getFlow(USER_B, "flow_b")?.name).toBe("Flujo B");
  });

  it("user A cannot insert a flow or step into business B", () => {
    const store = seedStore();
    expect(
      store.insertFlow(USER_A, {
        id: "flow_intrusion",
        organization_id: ORG_B,
        business_id: BIZ_B,
        name: "Intrusión",
      }),
    ).toEqual({ ok: false, reason: "rls_denied" });
    expect(
      store.insertFlowStep(USER_A, {
        id: "step_intrusion",
        organization_id: ORG_B,
        business_id: BIZ_B,
        flow_id: "flow_b",
        position: 1,
        body_text: "x",
      }),
    ).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.listFlowSteps(USER_A, "flow_b")).toEqual([]);
    expect(store.listFlowSteps(USER_B, "flow_b")).toHaveLength(1);
  });

  it("user A cannot read or insert step media of business B", () => {
    const store = seedStore();
    expect(store.listFlowStepMedia(USER_A, "step_b")).toEqual([]);
    expect(store.listFlowStepMedia(USER_B, "step_b").map((row) => row.id)).toEqual(
      ["media_b1", "media_b2"],
    );
    expect(
      store.insertFlowStepMedia(USER_A, {
        id: "media_intrusion",
        organization_id: ORG_B,
        business_id: BIZ_B,
        flow_id: "flow_b",
        step_id: "step_b",
        position: 2,
        media_path: "org_b/biz_b/flow_b/step_b/hack.jpg",
      }),
    ).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.listFlowStepMedia(USER_B, "step_b")).toHaveLength(2);
  });

  it("user A cannot read or insert WhatsApp conversations of business B", () => {
    const store = seedStore();
    expect(store.listConversations(USER_A).map((row) => row.id)).toEqual([
      "conv_a",
    ]);
    expect(store.getConversation(USER_A, "conv_b")).toBeNull();
    expect(
      store.insertConversation(USER_A, {
        id: "conv_intrusion",
        organization_id: ORG_B,
        business_id: BIZ_B,
        customer_wa_id: "51900000000",
      }),
    ).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.listWhatsAppMessages(USER_A, "conv_b")).toEqual([]);
    expect(
      store.insertWhatsAppMessage(USER_A, {
        id: "msg_intrusion",
        organization_id: ORG_B,
        business_id: BIZ_B,
        conversation_id: "conv_b",
        body_text: "x",
      }),
    ).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.listWhatsAppMessages(USER_B, "conv_b")).toHaveLength(1);
  });

  it("user A cannot read or insert payment accounts of business B", () => {
    const store = seedStore();
    expect(store.listPaymentAccounts(USER_A).map((row) => row.id)).toEqual([
      "pay_a",
    ]);
    expect(
      store.insertPaymentAccount(USER_A, {
        id: "pay_intrusion",
        organization_id: ORG_B,
        business_id: BIZ_B,
        method: "bcp",
        holder_name: "Intruso",
        account_number: "000",
      }),
    ).toEqual({ ok: false, reason: "rls_denied" });
    expect(store.listPaymentAccounts(USER_B).map((row) => row.id)).toEqual([
      "pay_b",
    ]);
  });
});

describe("SQL migration RLS coverage", () => {
  const migrationsDir = path.resolve(
    __dirname,
    "../../../supabase/migrations",
  );
  const phase1Path = path.join(
    migrationsDir,
    "20261117050000_phase1_core_schema.sql",
  );
  const bootstrapPath = path.join(
    migrationsDir,
    "20261209070000_bootstrap_new_tenant.sql",
  );
  const yapePath = path.join(
    migrationsDir,
    "20261214060000_yape_pipeline_payment_fields.sql",
  );
  const shalomJobsPath = path.join(
    migrationsDir,
    "20261214070000_shalom_browser_jobs.sql",
  );
  const contactsDocumentPath = path.join(
    migrationsDir,
    "20261215060000_contacts_document_number.sql",
  );
  const messageFlowsPath = path.join(
    migrationsDir,
    "20261221080000_message_flows.sql",
  );
  const whatsappPath = path.join(
    migrationsDir,
    "20261226050000_whatsapp_cloud_api.sql",
  );
  const paymentAccountsPath = path.join(
    migrationsDir,
    "20261230010000_business_payment_accounts.sql",
  );
  const stepMediaPath = path.join(
    migrationsDir,
    "20261230020000_message_flow_step_media.sql",
  );
  const saleCapturePath = path.join(
    migrationsDir,
    "20261230030000_whatsapp_sale_capture.sql",
  );
  const sql = readFileSync(phase1Path, "utf8");
  const bootstrapSql = readFileSync(bootstrapPath, "utf8");
  const yapeSql = readFileSync(yapePath, "utf8");
  const shalomJobsSql = readFileSync(shalomJobsPath, "utf8");
  const contactsDocumentSql = readFileSync(contactsDocumentPath, "utf8");
  const messageFlowsSql = readFileSync(messageFlowsPath, "utf8");
  const whatsappSql = readFileSync(whatsappPath, "utf8");
  const paymentAccountsSql = readFileSync(paymentAccountsPath, "utf8");
  const stepMediaSql = readFileSync(stepMediaPath, "utf8");
  const saleCaptureSql = readFileSync(saleCapturePath, "utf8");

  const businessTables = [
    "contacts",
    "pipelines",
    "pipeline_stages",
    "leads",
    "users",
  ] as const;

  it("creates required core tables", () => {
    for (const table of [
      "organizations",
      "businesses",
      "users",
      "contacts",
      "pipelines",
      "pipeline_stages",
      "leads",
    ]) {
      expect(sql).toMatch(new RegExp(`create table public\\.${table}\\b`, "i"));
    }
  });

  it("enables RLS on every business-data table", () => {
    for (const table of [
      "organizations",
      "businesses",
      ...businessTables,
    ]) {
      expect(sql).toMatch(
        new RegExp(
          `alter table public\\.${table} enable row level security`,
          "i",
        ),
      );
    }
  });

  it("defines is_business_member helper and member policies", () => {
    expect(sql).toMatch(/is_business_member/i);
    for (const table of ["contacts", "leads", "pipelines"]) {
      expect(sql).toMatch(
        new RegExp(`${table}_select_member`, "i"),
      );
      expect(sql).toMatch(
        new RegExp(`${table}_update_member`, "i"),
      );
      expect(sql).toMatch(
        new RegExp(`${table}_delete_member`, "i"),
      );
    }
  });

  it("requires organization_id + business_id on business-data tables", () => {
    for (const table of businessTables) {
      const block = sql.split(new RegExp(`create table public\\.${table}`))[1];
      expect(block).toBeTruthy();
      const untilNext = block!.split(/create table public\./)[0]!;
      expect(untilNext).toMatch(/organization_id uuid not null/i);
      expect(untilNext).toMatch(/business_id uuid not null/i);
    }
  });

  it("defines SECURITY DEFINER bootstrap_new_tenant for signup chicken-egg", () => {
    expect(bootstrapSql).toMatch(/create or replace function public\.bootstrap_new_tenant/i);
    expect(bootstrapSql).toMatch(/security definer/i);
    expect(bootstrapSql).toMatch(/grant execute[\s\S]*to service_role/i);
    expect(bootstrapSql).toMatch(/grant execute[\s\S]*to authenticated/i);
    expect(bootstrapSql).toMatch(/revoke all on function public\.bootstrap_new_tenant/i);
    expect(bootstrapSql).toMatch(/insert into public\.organizations/i);
    expect(bootstrapSql).toMatch(/insert into public\.businesses/i);
    expect(bootstrapSql).toMatch(/insert into public\.users/i);
    expect(bootstrapSql).toMatch(/insert into public\.pipelines/i);
    expect(bootstrapSql).toMatch(/insert into public\.pipeline_stages/i);
  });

  it("Yape migration adds payment columns under existing leads RLS", () => {
    expect(yapeSql).toMatch(/deposit_amount numeric\(14,\s*2\)/i);
    expect(yapeSql).toMatch(/payment_status text/i);
    expect(yapeSql).toMatch(/payment_proof_url text/i);
    expect(yapeSql).toMatch(/shalom_guide text/i);
    expect(yapeSql).toMatch(/shalom_key text/i);
    expect(yapeSql).toMatch(/shalom_tracking text/i);
    expect(yapeSql).toMatch(/leads_payment_status_check/i);
    expect(yapeSql).toMatch(/pendiente_adelanto/);
    expect(yapeSql).toMatch(/adelanto_ok/);
    expect(yapeSql).toMatch(/saldo_pendiente/);
    expect(yapeSql).toMatch(/pagado/);
    // No new table without RLS — columns inherit leads policies.
    expect(yapeSql).not.toMatch(/create table public\./i);
  });

  it("Yape migration seeds template stages and member-safe apply RPC", () => {
    expect(yapeSql).toMatch(/ensure_yape_pipeline_stages/i);
    expect(yapeSql).toMatch(/apply_yape_pipeline_template/i);
    expect(yapeSql).toMatch(/is_business_member/i);
    expect(yapeSql).toMatch(/Adelanto pendiente/);
    expect(yapeSql).toMatch(/Enviado Shalom/);
    expect(yapeSql).toMatch(/Entregado/);
    expect(yapeSql).toMatch(
      /create or replace function public\.bootstrap_new_tenant/i,
    );
  });

  it("Shalom jobs migration matches worker claim/complete + RLS", () => {
    expect(shalomJobsSql).toMatch(
      /create table if not exists public\.shalom_browser_jobs/i,
    );
    expect(shalomJobsSql).toMatch(
      /create table if not exists public\.shalom_browser_job_events/i,
    );
    expect(shalomJobsSql).toMatch(/CREATE_SHIPMENT/);
    expect(shalomJobsSql).toMatch(/PENDING/);
    expect(shalomJobsSql).toMatch(/CLAIMED/);
    expect(shalomJobsSql).toMatch(/SUCCEEDED/);
    expect(shalomJobsSql).toMatch(/FAILED/);
    expect(shalomJobsSql).toMatch(/claim_shalom_browser_jobs/i);
    expect(shalomJobsSql).toMatch(/complete_shalom_browser_job/i);
    expect(shalomJobsSql).toMatch(/for update skip locked/i);
    expect(shalomJobsSql).toMatch(/security definer/i);
    expect(shalomJobsSql).toMatch(
      /grant execute on function public\.claim_shalom_browser_jobs/i,
    );
    expect(shalomJobsSql).toMatch(
      /grant execute on function public\.complete_shalom_browser_job/i,
    );
    expect(shalomJobsSql).toMatch(/to service_role/i);
    expect(shalomJobsSql).toMatch(
      /alter table public\.shalom_browser_jobs enable row level security/i,
    );
    expect(shalomJobsSql).toMatch(/shalom_browser_jobs_select_member/i);
    expect(shalomJobsSql).toMatch(/shalom_browser_jobs_insert_member/i);
    expect(shalomJobsSql).toMatch(/is_business_member/i);
    expect(shalomJobsSql).toMatch(/lead_id/i);
  });

  it("contacts document_number migration is additive (no RLS rewrite)", () => {
    expect(contactsDocumentSql).toMatch(
      /alter table public\.contacts/i,
    );
    expect(contactsDocumentSql).toMatch(
      /add column if not exists document_number text/i,
    );
    expect(contactsDocumentSql).not.toMatch(/create table public\./i);
    expect(contactsDocumentSql).not.toMatch(/create policy/i);
    expect(contactsDocumentSql).not.toMatch(/enable row level security/i);
  });

  it("message flows migration creates tables, RLS, and private storage bucket", () => {
    expect(messageFlowsSql).toMatch(
      /create table if not exists public\.message_flows/i,
    );
    expect(messageFlowsSql).toMatch(
      /create table if not exists public\.message_flow_steps/i,
    );
    const flowsBlock = messageFlowsSql.split(
      /create table if not exists public\.message_flows/,
    )[1];
    expect(flowsBlock).toBeTruthy();
    const flowsUntilNext = flowsBlock!.split(/create table if not exists public\./)[0]!;
    expect(flowsUntilNext).toMatch(/organization_id uuid not null/i);
    expect(flowsUntilNext).toMatch(/business_id uuid not null/i);

    const stepsBlock = messageFlowsSql.split(
      /create table if not exists public\.message_flow_steps/,
    )[1];
    expect(stepsBlock).toBeTruthy();
    const stepsUntilNext = stepsBlock!.split(/create index if not exists/)[0]!;
    expect(stepsUntilNext).toMatch(/organization_id uuid not null/i);
    expect(stepsUntilNext).toMatch(/business_id uuid not null/i);
    expect(stepsUntilNext).toMatch(/media_kind/);
    expect(stepsUntilNext).toMatch(/media_path/);

    expect(messageFlowsSql).toMatch(
      /alter table public\.message_flows enable row level security/i,
    );
    expect(messageFlowsSql).toMatch(
      /alter table public\.message_flow_steps enable row level security/i,
    );
    expect(messageFlowsSql).toMatch(/message_flows_select_member/i);
    expect(messageFlowsSql).toMatch(/message_flows_insert_member/i);
    expect(messageFlowsSql).toMatch(/message_flow_steps_select_member/i);
    expect(messageFlowsSql).toMatch(/message_flow_steps_delete_member/i);
    expect(messageFlowsSql).toMatch(/is_business_member/i);
    expect(messageFlowsSql).toMatch(/message-flow-media/);
    expect(messageFlowsSql).toMatch(/message_flow_media_tenant_ok/i);
    expect(messageFlowsSql).toMatch(/storage\.objects/i);
    expect(messageFlowsSql).toMatch(/false,/);
  });

  it("WhatsApp Cloud API migration creates conversations, messages, RLS, and one active flow", () => {
    expect(whatsappSql).toMatch(
      /create table if not exists public\.whatsapp_connections/i,
    );
    expect(whatsappSql).toMatch(
      /create table if not exists public\.whatsapp_conversations/i,
    );
    expect(whatsappSql).toMatch(
      /create table if not exists public\.whatsapp_messages/i,
    );
    expect(whatsappSql).toMatch(/provider_message_id/i);
    expect(whatsappSql).toMatch(/add column if not exists is_active boolean/i);
    expect(whatsappSql).toMatch(
      /alter table public\.whatsapp_connections enable row level security/i,
    );
    expect(whatsappSql).toMatch(
      /alter table public\.whatsapp_conversations enable row level security/i,
    );
    expect(whatsappSql).toMatch(
      /alter table public\.whatsapp_messages enable row level security/i,
    );
    expect(whatsappSql).toMatch(/whatsapp_conversations_select_member/i);
    expect(whatsappSql).toMatch(/whatsapp_messages_insert_member/i);
    expect(whatsappSql).toMatch(/is_business_member/i);

    for (const table of [
      "whatsapp_connections",
      "whatsapp_conversations",
      "whatsapp_messages",
    ]) {
      const block = whatsappSql.split(
        new RegExp(`create table if not exists public\\.${table}`),
      )[1];
      expect(block).toBeTruthy();
      const untilNext = block!.split(/create table if not exists public\./)[0]!;
      expect(untilNext).toMatch(/organization_id uuid not null/i);
      expect(untilNext).toMatch(/business_id uuid not null/i);
    }
  });

  it("payment accounts migration stores methods with RLS and no seed numbers", () => {
    expect(paymentAccountsSql).toMatch(
      /create table if not exists public\.business_payment_accounts/i,
    );
    expect(paymentAccountsSql).toMatch(/organization_id uuid not null/i);
    expect(paymentAccountsSql).toMatch(/business_id uuid not null/i);
    expect(paymentAccountsSql).toMatch(/yape/);
    expect(paymentAccountsSql).toMatch(/bcp/);
    expect(paymentAccountsSql).toMatch(/banco_nacion/);
    expect(paymentAccountsSql).toMatch(
      /alter table public\.business_payment_accounts enable row level security/i,
    );
    expect(paymentAccountsSql).toMatch(
      /business_payment_accounts_select_member/i,
    );
    expect(paymentAccountsSql).toMatch(/is_business_member/i);
    expect(paymentAccountsSql).not.toMatch(/insert into public\.business_payment_accounts/i);
    expect(paymentAccountsSql).not.toMatch(/\b9\d{8}\b/);
  });

  it("step media migration stores several files per step with RLS", () => {
    expect(stepMediaSql).toMatch(
      /create table if not exists public\.message_flow_step_media/i,
    );
    expect(stepMediaSql).toMatch(/organization_id uuid not null/i);
    expect(stepMediaSql).toMatch(/business_id uuid not null/i);
    expect(stepMediaSql).toMatch(/step_id uuid not null/i);
    expect(stepMediaSql).toMatch(/position integer not null/i);
    expect(stepMediaSql).toMatch(/media_path text not null/i);
    expect(stepMediaSql).toMatch(
      /unique \(step_id, position\)/i,
    );
    expect(stepMediaSql).toMatch(
      /alter table public\.message_flow_step_media enable row level security/i,
    );
    expect(stepMediaSql).toMatch(/message_flow_step_media_select_member/i);
    expect(stepMediaSql).toMatch(/message_flow_step_media_insert_member/i);
    expect(stepMediaSql).toMatch(/is_business_member/i);
    expect(stepMediaSql).toMatch(
      /insert into public\.message_flow_step_media/i,
    );
    expect(stepMediaSql).toMatch(/from public\.message_flow_steps s/i);
  });

  it("sale capture migration adds shipping fields and private inbound media", () => {
    expect(saleCaptureSql).toMatch(/add column if not exists city text/i);
    expect(saleCaptureSql).toMatch(
      /add column if not exists shalom_agency text/i,
    );
    expect(saleCaptureSql).toMatch(/add column if not exists media_path text/i);
    expect(saleCaptureSql).toMatch(
      /add column if not exists payment_proof_path text/i,
    );
    expect(saleCaptureSql).toMatch(/whatsapp-inbound-media/);
    expect(saleCaptureSql).toMatch(/whatsapp_inbound_media_tenant_ok/i);
    expect(saleCaptureSql).toMatch(/is_business_member/i);
    expect(saleCaptureSql).toMatch(/whatsapp_inbound_media_select_member/i);
    expect(saleCaptureSql).not.toMatch(/adelanto_ok/);
    expect(saleCaptureSql).not.toMatch(/shalom_browser_jobs/);
  });
});
