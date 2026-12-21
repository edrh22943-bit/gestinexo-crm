import { notFound } from "next/navigation";
import { ContactDetail } from "@/components/contacts/contact-detail";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { loadSaleFlowOptions } from "@/lib/flows/list";
import { coerceLeadAmount } from "@/lib/leads/amount";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const [contactResult, leadsResult, stagesResult, flowOptions] = await Promise.all([
    supabase
      .from("contacts")
      .select("*")
      .eq("id", id)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .maybeSingle(),
    supabase
      .from("leads")
      .select("*")
      .eq("contact_id", id)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .order("created_at", { ascending: false }),
    supabase
      .from("pipeline_stages")
      .select("id, name")
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id),
    loadSaleFlowOptions(supabase, filter),
  ]);

  if (contactResult.error) {
    return (
      <p
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        role="alert"
      >
        {toUserFacingCrmError(contactResult.error, "contact")}
      </p>
    );
  }

  if (!contactResult.data) {
    notFound();
  }

  const stageNameById = new Map(
    (stagesResult.data ?? []).map((s) => [s.id, s.name]),
  );

  const leads = (leadsResult.data ?? []).map((lead) => ({
    lead: {
      ...lead,
      amount: coerceLeadAmount(lead.amount),
    },
    stageName: stageNameById.get(lead.stage_id) ?? lead.stage_id,
  }));

  return (
    <ContactDetail
      contact={contactResult.data}
      leads={leads}
      saleFlows={flowOptions.flows}
      flowsSchemaMissing={flowOptions.schemaMissing}
    />
  );
}
