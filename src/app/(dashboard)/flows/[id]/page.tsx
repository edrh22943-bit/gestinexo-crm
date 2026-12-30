import { notFound } from "next/navigation";
import { FlowEditor } from "@/components/flows/flow-editor";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import {
  FLOWS_SCHEMA_MISSING_MESSAGE,
  isMissingFlowsSchemaError,
} from "@/lib/flows/schema";
import { toFlowStepViews } from "@/lib/flows/views";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";
import type { MessageFlowStepRow } from "@/types/database";

export const instant = false;

export default async function FlowDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: flow, error } = await supabase
    .from("message_flows")
    .select("*")
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (error) {
    return (
      <p
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        role="alert"
      >
        {isMissingFlowsSchemaError(error)
          ? FLOWS_SCHEMA_MISSING_MESSAGE
          : toUserFacingCrmError(error, "flow")}
      </p>
    );
  }

  if (!flow) {
    notFound();
  }

  const { data: steps, error: stepsError } = await supabase
    .from("message_flow_steps")
    .select("*")
    .eq("flow_id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("position", { ascending: true });

  if (stepsError) {
    return (
      <p
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        role="alert"
      >
        {toUserFacingCrmError(stepsError, "flow_step")}
      </p>
    );
  }

  const views = await toFlowStepViews(
    supabase,
    (steps ?? []) as MessageFlowStepRow[],
    filter.organization_id,
    filter.business_id,
    id,
  );

  return <FlowEditor flow={flow} steps={views} />;
}
