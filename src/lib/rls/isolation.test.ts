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
  const sql = readFileSync(phase1Path, "utf8");
  const bootstrapSql = readFileSync(bootstrapPath, "utf8");
  const yapeSql = readFileSync(yapePath, "utf8");
  const shalomJobsSql = readFileSync(shalomJobsPath, "utf8");
  const contactsDocumentSql = readFileSync(contactsDocumentPath, "utf8");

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
});
