import { notFound } from "next/navigation";
import { FlowPlayer } from "@/components/flows/flow-player";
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

export default async function FlowUsePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ leadId?: string; contactId?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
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

  const { data: steps } = await supabase
    .from("message_flow_steps")
    .select("*")
    .eq("flow_id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("position", { ascending: true });

  const views = await toFlowStepViews(
    supabase,
    (steps ?? []) as MessageFlowStepRow[],
    filter.organization_id,
    filter.business_id,
    id,
  );

  let leadTitle: string | null = null;
  let contactName: string | null = null;
  let contactPhone: string | null = null;
  let backHref = "/flows";
  let backLabel = "Flujos";

  if (query.leadId) {
    const { data: lead } = await supabase
      .from("leads")
      .select("id, title, contact_id")
      .eq("id", query.leadId)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .maybeSingle();
    if (lead) {
      leadTitle = lead.title;
      backHref = `/leads/${lead.id}`;
      backLabel = "Oportunidad";
      const { data: contact } = await supabase
        .from("contacts")
        .select("name, phone_e164")
        .eq("id", lead.contact_id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .maybeSingle();
      contactName = contact?.name ?? null;
      contactPhone = contact?.phone_e164 ?? null;
    }
  } else if (query.contactId) {
    const { data: contact } = await supabase
      .from("contacts")
      .select("id, name, phone_e164")
      .eq("id", query.contactId)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .maybeSingle();
    if (contact) {
      contactName = contact.name;
      contactPhone = contact.phone_e164;
      backHref = `/contacts/${contact.id}`;
      backLabel = "Contacto";
    }
  }

  return (
    <FlowPlayer
      context={{
        flowId: flow.id,
        flowName: flow.name,
        contactName,
        contactPhone,
        leadTitle,
        backHref,
        backLabel,
      }}
      steps={views}
    />
  );
}
