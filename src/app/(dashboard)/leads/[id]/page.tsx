import { notFound } from "next/navigation";
import { LeadDetail } from "@/components/leads/lead-detail";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { coerceLeadAmount } from "@/lib/leads/amount";
import { isPaymentStatus } from "@/lib/leads/payment";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const [leadResult, contactsResult, stagesResult] = await Promise.all([
    supabase
      .from("leads")
      .select("*")
      .eq("id", id)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .maybeSingle(),
    supabase
      .from("contacts")
      .select("id, name")
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .order("name", { ascending: true }),
    supabase
      .from("pipeline_stages")
      .select("id, name, pipeline_id, position")
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .order("position", { ascending: true }),
  ]);

  if (leadResult.error) {
    return (
      <p
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        role="alert"
      >
        {toUserFacingCrmError(leadResult.error, "lead")}
      </p>
    );
  }

  if (!leadResult.data) {
    notFound();
  }

  const lead = {
    ...leadResult.data,
    amount: coerceLeadAmount(leadResult.data.amount),
    deposit_amount: coerceLeadAmount(leadResult.data.deposit_amount),
    payment_status: isPaymentStatus(leadResult.data.payment_status)
      ? leadResult.data.payment_status
      : leadResult.data.payment_status ?? "pendiente_adelanto",
  };

  const stages = (stagesResult.data ?? [])
    .filter((s) => s.pipeline_id === lead.pipeline_id)
    .map((s) => ({ id: s.id, label: s.name }));
  const contacts = (contactsResult.data ?? []).map((c) => ({
    id: c.id,
    label: c.name,
  }));
  const contactName =
    contacts.find((c) => c.id === lead.contact_id)?.label ?? lead.contact_id;
  const stageName =
    stages.find((s) => s.id === lead.stage_id)?.label ?? lead.stage_id;

  return (
    <LeadDetail
      lead={lead}
      contactName={contactName}
      stageName={stageName}
      contacts={contacts}
      stages={stages}
      pipelineId={lead.pipeline_id}
    />
  );
}
