import { notFound } from "next/navigation";
import { LeadDetail } from "@/components/leads/lead-detail";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { coerceLeadAmount } from "@/lib/leads/amount";
import { isPaymentStatus } from "@/lib/leads/payment";
import { loadSaleFlowOptions } from "@/lib/flows/list";
import { isShalomJobStatus } from "@/lib/shalom/payload";
import { signInboundMediaUrl } from "@/lib/whatsapp/inbound-media-storage";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";
import type { ShalomBrowserJobRow, ShalomJobType } from "@/types/database";

export const instant = false;

function normalizeShalomJob(
  row: Record<string, unknown> | null | undefined,
): ShalomBrowserJobRow | null {
  if (!row || typeof row.id !== "string") return null;
  const status = isShalomJobStatus(row.status) ? row.status : "PENDING";
  const jobType =
    row.job_type === "TRACK_SHIPMENT" || row.job_type === "CREATE_SHIPMENT"
      ? (row.job_type as ShalomJobType)
      : "CREATE_SHIPMENT";
  return {
    id: row.id,
    organization_id:
      typeof row.organization_id === "string" ? row.organization_id : null,
    business_id:
      typeof row.business_id === "string" ? row.business_id : null,
    lead_id: typeof row.lead_id === "string" ? row.lead_id : null,
    job_type: jobType,
    status,
    payload:
      row.payload && typeof row.payload === "object"
        ? (row.payload as Record<string, unknown>)
        : {},
    result:
      row.result && typeof row.result === "object"
        ? (row.result as Record<string, unknown>)
        : {},
    error: typeof row.error === "string" ? row.error : null,
    worker_id: typeof row.worker_id === "string" ? row.worker_id : null,
    claimed_at: typeof row.claimed_at === "string" ? row.claimed_at : null,
    completed_at:
      typeof row.completed_at === "string" ? row.completed_at : null,
    created_at:
      typeof row.created_at === "string" ? row.created_at : new Date(0).toISOString(),
    updated_at:
      typeof row.updated_at === "string" ? row.updated_at : new Date(0).toISOString(),
  };
}

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const [leadResult, contactsResult, stagesResult, jobResult, flowOptions] =
    await Promise.all([
      supabase
        .from("leads")
        .select("*")
        .eq("id", id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .maybeSingle(),
      supabase
        .from("contacts")
        .select("id, name, document_number, city, shalom_agency")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("name", { ascending: true }),
      supabase
        .from("pipeline_stages")
        .select("id, name, pipeline_id, position")
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("position", { ascending: true }),
      supabase
        .from("shalom_browser_jobs")
        .select("*")
        .eq("lead_id", id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      loadSaleFlowOptions(supabase, filter),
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
  type ContactListRow = {
    id: string;
    name: string;
    document_number: string | null;
    city?: string | null;
    shalom_agency?: string | null;
  };
  let contactRows: ContactListRow[] = contactsResult.data ?? [];
  if (contactsResult.error) {
    const fallback = await supabase
      .from("contacts")
      .select("id, name, document_number")
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .order("name", { ascending: true });
    contactRows = fallback.data ?? [];
  }
  const contacts = contactRows.map((c) => ({
    id: c.id,
    label: c.name,
  }));
  const linkedContact = contactRows.find((c) => c.id === lead.contact_id);
  const contactName = linkedContact?.name ?? lead.contact_id;
  const contactDocumentNumber = linkedContact?.document_number ?? null;
  const contactCity =
    linkedContact && "city" in linkedContact
      ? ((linkedContact.city as string | null) ?? null)
      : null;
  const contactAgency =
    linkedContact && "shalom_agency" in linkedContact
      ? ((linkedContact.shalom_agency as string | null) ?? null)
      : null;
  const proofImageUrl = await signInboundMediaUrl(
    supabase,
    "payment_proof_path" in lead
      ? ((lead.payment_proof_path as string | null) ?? null)
      : null,
    filter.organization_id,
    filter.business_id,
  );
  const stageName =
    stages.find((s) => s.id === lead.stage_id)?.label ?? lead.stage_id;

  // Si la migración de jobs aún no está aplicada, no tumbamos el detalle.
  const latestShalomJob = jobResult.error
    ? null
    : normalizeShalomJob(jobResult.data as Record<string, unknown> | null);

  return (
    <LeadDetail
      lead={lead}
      contactName={contactName}
      contactDocumentNumber={contactDocumentNumber}
      contactCity={contactCity}
      contactAgency={contactAgency}
      proofImageUrl={proofImageUrl}
      stageName={stageName}
      contacts={contacts}
      stages={stages}
      pipelineId={lead.pipeline_id}
      latestShalomJob={latestShalomJob}
      saleFlows={flowOptions.flows}
      flowsSchemaMissing={flowOptions.schemaMissing}
    />
  );
}
