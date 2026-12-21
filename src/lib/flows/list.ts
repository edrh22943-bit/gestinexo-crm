import "server-only";

import { isMissingFlowsSchemaError } from "@/lib/flows/schema";
import type { createClient } from "@/lib/supabase/server";
import type { SaleFlowOption } from "@/components/flows/sale-flow-launcher";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function loadSaleFlowOptions(
  supabase: ServerClient,
  filter: { organization_id: string; business_id: string },
): Promise<{ flows: SaleFlowOption[]; schemaMissing: boolean }> {
  const { data: flows, error } = await supabase
    .from("message_flows")
    .select("id, name")
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingFlowsSchemaError(error)) {
      return { flows: [], schemaMissing: true };
    }
    return { flows: [], schemaMissing: false };
  }

  const ids = (flows ?? []).map((flow) => flow.id);
  const counts = new Map<string, number>();
  if (ids.length > 0) {
    const { data: steps } = await supabase
      .from("message_flow_steps")
      .select("flow_id")
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .in("flow_id", ids);
    for (const step of steps ?? []) {
      counts.set(step.flow_id, (counts.get(step.flow_id) ?? 0) + 1);
    }
  }

  return {
    schemaMissing: false,
    flows: (flows ?? []).map((flow) => ({
      id: flow.id,
      name: flow.name,
      stepCount: counts.get(flow.id) ?? 0,
    })),
  };
}
