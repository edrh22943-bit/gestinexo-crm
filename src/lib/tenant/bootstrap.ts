import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertTenantScope, type TenantScope } from "@/lib/tenant/scope";

export type BootstrapTenantInput = {
  authUserId: string;
  email: string;
  fullName: string;
  organizationName: string;
  businessName: string;
};

export type BootstrapTenantResult = TenantScope & {
  membershipId: string;
  pipelineId: string;
  defaultStageId: string;
  idempotent?: boolean;
};

type BootstrapRpcRow = {
  organization_id: string;
  business_id: string;
  membership_id: string;
  pipeline_id: string | null;
  default_stage_id: string | null;
  idempotent?: boolean;
};

/**
 * Creates org + business + membership + default pipeline/stages for a new user.
 * Calls SECURITY DEFINER RPC `bootstrap_new_tenant` via the service-role client
 * (server-only) so chicken-egg RLS cannot block the first membership.
 * Works even when email confirmation means there is no user session yet.
 */
export async function bootstrapTenantForUser(
  input: BootstrapTenantInput,
): Promise<BootstrapTenantResult> {
  const admin = createAdminClient();

  const { data, error } = await admin.rpc("bootstrap_new_tenant", {
    p_auth_user_id: input.authUserId,
    p_email: input.email,
    p_full_name: input.fullName,
    p_organization_name: input.organizationName,
    p_business_name: input.businessName,
  });

  if (error) {
    const detail = [error.message, error.code, error.details, error.hint]
      .filter(Boolean)
      .join(" | ");
    throw new Error(detail || "bootstrap_new_tenant RPC failed");
  }

  const row = normalizeRpcPayload(data);
  if (!row) {
    throw new Error(
      "bootstrap_new_tenant returned an empty payload (revisa la migración RPC)",
    );
  }

  if (!row.pipeline_id || !row.default_stage_id) {
    throw new Error(
      "bootstrap_new_tenant incomplete: missing pipeline/stage (membresía existente sin embudo?)",
    );
  }

  const scope = assertTenantScope({
    organizationId: row.organization_id,
    businessId: row.business_id,
  });

  return {
    ...scope,
    membershipId: row.membership_id,
    pipelineId: row.pipeline_id,
    defaultStageId: row.default_stage_id,
    idempotent: Boolean(row.idempotent),
  };
}

function normalizeRpcPayload(data: unknown): BootstrapRpcRow | null {
  if (!data) return null;
  if (typeof data === "string") {
    try {
      return normalizeRpcPayload(JSON.parse(data));
    } catch {
      return null;
    }
  }
  if (typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  const organization_id = stringField(obj, "organization_id");
  const business_id = stringField(obj, "business_id");
  const membership_id = stringField(obj, "membership_id");
  if (!organization_id || !business_id || !membership_id) return null;
  return {
    organization_id,
    business_id,
    membership_id,
    pipeline_id: stringField(obj, "pipeline_id"),
    default_stage_id: stringField(obj, "default_stage_id"),
    idempotent: Boolean(obj.idempotent),
  };
}

function stringField(
  obj: Record<string, unknown>,
  key: string,
): string | null {
  const value = obj[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}
