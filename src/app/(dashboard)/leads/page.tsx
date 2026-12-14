import { LeadCreateForm } from "@/components/leads/lead-create-form";
import { LeadsPanel } from "@/components/leads/leads-panel";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { coerceLeadAmount } from "@/lib/leads/amount";
import { isPaymentStatus } from "@/lib/leads/payment";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function LeadsPage() {
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const [leadsResult, contactsResult, pipelinesResult, stagesResult] =
    await Promise.all([
      supabase
        .from("leads")
        .select("*")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contacts")
        .select("id, name")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("name", { ascending: true }),
      supabase
        .from("pipelines")
        .select("id, name")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("created_at", { ascending: true })
        .limit(1),
      supabase
        .from("pipeline_stages")
        .select("id, name, pipeline_id, position")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("position", { ascending: true }),
    ]);

  const pipelineId = pipelinesResult.data?.[0]?.id ?? "";
  const stages = (stagesResult.data ?? [])
    .filter((s) => !pipelineId || s.pipeline_id === pipelineId)
    .map((s) => ({ id: s.id, label: s.name }));
  const contacts = (contactsResult.data ?? []).map((c) => ({
    id: c.id,
    label: c.name,
  }));
  const contactNameById = new Map(
    (contactsResult.data ?? []).map((c) => [c.id, c.name]),
  );
  const stageNameById = new Map(
    (stagesResult.data ?? []).map((s) => [s.id, s.name]),
  );
  const canCreate =
    Boolean(pipelineId) && contacts.length > 0 && stages.length > 0;

  const items = (leadsResult.data ?? []).map((lead) => ({
    lead: {
      ...lead,
      // Normalize PostgREST numeric strings so list/edit always see number | null.
      amount: coerceLeadAmount(lead.amount),
      deposit_amount: coerceLeadAmount(lead.deposit_amount),
      payment_status: isPaymentStatus(lead.payment_status)
        ? lead.payment_status
        : lead.payment_status ?? "pendiente_adelanto",
    },
    contactName: contactNameById.get(lead.contact_id) ?? lead.contact_id,
    stageName: stageNameById.get(lead.stage_id) ?? lead.stage_id,
    pipelineId: lead.pipeline_id || pipelineId,
  }));

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-gx-ink">
          Oportunidades
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Leads vinculados a contactos y etapas del embudo del negocio.
        </p>
      </div>

      <div id="nueva-oportunidad">
        <LeadCreateForm
          contacts={contacts}
          stages={stages}
          pipelineId={pipelineId}
        />
      </div>

      {leadsResult.error ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {toUserFacingCrmError(leadsResult.error, "lead")}
        </p>
      ) : null}

      <LeadsPanel
        items={items}
        contacts={contacts}
        stages={stages}
        canCreate={canCreate}
      />
    </div>
  );
}
