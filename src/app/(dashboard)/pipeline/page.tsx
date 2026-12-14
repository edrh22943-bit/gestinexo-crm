import { PipelineBoard } from "@/components/pipeline/pipeline-board";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { coerceLeadAmount } from "@/lib/leads/amount";
import { isPaymentStatus } from "@/lib/leads/payment";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function PipelinePage() {
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const [pipelinesResult, stagesResult, leadsResult, contactsResult] =
    await Promise.all([
      supabase
        .from("pipelines")
        .select("id, name")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("created_at", { ascending: true })
        .limit(1),
      supabase
        .from("pipeline_stages")
        .select("id, name, position, pipeline_id")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("position", { ascending: true }),
      supabase
        .from("leads")
        .select("*")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("updated_at", { ascending: false }),
      supabase
        .from("contacts")
        .select("id, name")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id),
    ]);

  const pipeline = pipelinesResult.data?.[0] ?? null;
  const pipelineId = pipeline?.id ?? "";
  const stages = (stagesResult.data ?? []).filter(
    (s) => !pipelineId || s.pipeline_id === pipelineId,
  );
  const contactNameById = new Map(
    (contactsResult.data ?? []).map((c) => [c.id, c.name]),
  );

  const items = (leadsResult.data ?? [])
    .filter((lead) => !pipelineId || lead.pipeline_id === pipelineId)
    .map((lead) => ({
      lead: {
        ...lead,
        amount: coerceLeadAmount(lead.amount),
        deposit_amount: coerceLeadAmount(lead.deposit_amount),
        payment_status: isPaymentStatus(lead.payment_status)
          ? lead.payment_status
          : lead.payment_status ?? "pendiente_adelanto",
      },
      contactName: contactNameById.get(lead.contact_id) ?? "Contacto",
    }));

  const loadError =
    pipelinesResult.error ||
    stagesResult.error ||
    leadsResult.error ||
    contactsResult.error;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-gx-ink">
          Embudo
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Tablero por etapas del negocio actual. Mueve oportunidades entre
          columnas sin salir del embudo.
        </p>
      </div>

      {loadError ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {toUserFacingCrmError(loadError, "pipeline")}
        </p>
      ) : null}

      <PipelineBoard
        pipelineId={pipelineId}
        pipelineName={pipeline?.name ?? "Ventas"}
        stages={stages}
        items={items}
      />
    </div>
  );
}
