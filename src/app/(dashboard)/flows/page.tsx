import { FlowsPanel } from "@/components/flows/flows-panel";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import {
  FLOWS_SCHEMA_MISSING_MESSAGE,
  isMissingFlowsSchemaError,
} from "@/lib/flows/schema";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function FlowsPage() {
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: flows, error } = await supabase
    .from("message_flows")
    .select("*")
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("created_at", { ascending: false });

  const schemaMissing = Boolean(error && isMissingFlowsSchemaError(error));

  const ids = (flows ?? []).map((flow) => flow.id);
  const counts = new Map<string, number>();
  if (!error && ids.length > 0) {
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

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-gx-ink">
          Flujos
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Arma secuencias de venta: textos, imágenes y videos en orden. Activa
          un flujo para que WhatsApp responda con el siguiente paso de texto.
        </p>
      </div>

      {schemaMissing ? (
        <p
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          role="alert"
        >
          {FLOWS_SCHEMA_MISSING_MESSAGE}
        </p>
      ) : error ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {toUserFacingCrmError(error, "flow")}
        </p>
      ) : null}

      <FlowsPanel
        items={(flows ?? []).map((flow) => ({
          flow,
          stepCount: counts.get(flow.id) ?? 0,
        }))}
      />
    </div>
  );
}
