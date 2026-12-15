"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveMembership } from "@/lib/auth/membership";
import { requireDocumentForShalom } from "@/lib/contacts/document";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { buildLeadInsert, buildLeadUpdate } from "@/lib/leads/payload";
import { parseOptionalText } from "@/lib/leads/payment";
import {
  buildCreateShipmentPayload,
  canEnqueueShalomShipment,
} from "@/lib/shalom/payload";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export type LeadActionState = {
  error?: string;
  success?: string;
};

/** FormData may omit amount or send whitespace; keep raw string for parseAmount. */
function readFormText(formData: FormData, key: string): string {
  const raw = formData.get(key);
  if (raw == null || typeof raw !== "string") {
    return "";
  }
  return raw.trim();
}

function leadWriteFromForm(formData: FormData) {
  return {
    title: String(formData.get("title") ?? ""),
    contactId: String(formData.get("contactId") ?? ""),
    pipelineId: String(formData.get("pipelineId") ?? ""),
    stageId: String(formData.get("stageId") ?? ""),
    amount: readFormText(formData, "amount"),
    depositAmount: readFormText(formData, "depositAmount"),
    paymentStatus: readFormText(formData, "paymentStatus"),
    paymentProofUrl: readFormText(formData, "paymentProofUrl"),
    shalomGuide: readFormText(formData, "shalomGuide"),
    shalomKey: readFormText(formData, "shalomKey"),
    shalomTracking: readFormText(formData, "shalomTracking"),
  };
}

function revalidateCrmPaths(leadId?: string, contactId?: string) {
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  revalidatePath("/pipeline");
  revalidatePath("/contacts");
  if (leadId) {
    revalidatePath(`/leads/${leadId}`);
  }
  if (contactId) {
    revalidatePath(`/contacts/${contactId}`);
  }
}

export async function createLeadAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const membership = await requireActiveMembership();
  const input = leadWriteFromForm(formData);
  const built = buildLeadInsert(membership, input);
  if (!built.ok) {
    return { error: built.error };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("leads").insert(built.payload);
  if (error) {
    return { error: toUserFacingCrmError(error, "lead") };
  }

  revalidateCrmPaths(undefined, input.contactId || undefined);
  return { success: "Oportunidad creada" };
}

export async function updateLeadAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  if (!id) {
    return { error: "Oportunidad no válida" };
  }

  const input = leadWriteFromForm(formData);
  const built = buildLeadUpdate(input);
  if (!built.ok) {
    return { error: built.error };
  }

  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .update(built.payload)
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) {
    return { error: toUserFacingCrmError(error, "lead") };
  }
  if (!data?.length) {
    return { error: "Oportunidad no encontrada o sin permiso" };
  }

  revalidateCrmPaths(id, input.contactId || undefined);
  return { success: "Oportunidad actualizada" };
}

export async function moveLeadStageAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  const stageId = String(formData.get("stageId") ?? "");
  const pipelineId = String(formData.get("pipelineId") ?? "");

  if (!id) {
    return { error: "Oportunidad no válida" };
  }
  if (!stageId || !pipelineId) {
    return { error: "Embudo y etapa son obligatorios" };
  }

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  // Ensure stage belongs to this business + pipeline (RLS + explicit filter).
  const { data: stage, error: stageError } = await supabase
    .from("pipeline_stages")
    .select("id, pipeline_id")
    .eq("id", stageId)
    .eq("pipeline_id", pipelineId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (stageError) {
    return { error: toUserFacingCrmError(stageError, "stage") };
  }
  if (!stage) {
    return { error: "Etapa no encontrada o sin permiso" };
  }

  const { data, error } = await supabase
    .from("leads")
    .update({ stage_id: stageId, pipeline_id: pipelineId })
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id, contact_id");

  if (error) {
    return { error: toUserFacingCrmError(error, "lead") };
  }
  if (!data?.length) {
    return { error: "Oportunidad no encontrada o sin permiso" };
  }

  revalidateCrmPaths(id, data[0]?.contact_id);
  return { success: "Etapa actualizada" };
}

export async function deleteLeadAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  if (!id) {
    return { error: "Oportunidad no válida" };
  }

  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .delete()
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id, contact_id");

  if (error) {
    return { error: toUserFacingCrmError(error, "lead") };
  }
  if (!data?.length) {
    return { error: "Oportunidad no encontrada o sin permiso" };
  }

  revalidateCrmPaths(id, data[0]?.contact_id);
  redirect("/leads");
}

/**
 * Encola CREATE_SHIPMENT para gestinexo-shalom-worker (tabla shalom_browser_jobs).
 */
export async function enqueueShalomShipmentAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const membership = await requireActiveMembership();
  const leadId = String(formData.get("leadId") ?? "");
  if (!leadId) {
    return { error: "Oportunidad no válida" };
  }

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select(
      "id, contact_id, payment_status, stage_id, organization_id, business_id",
    )
    .eq("id", leadId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (leadError) {
    return { error: toUserFacingCrmError(leadError, "lead") };
  }
  if (!lead) {
    return { error: "Oportunidad no encontrada o sin permiso" };
  }

  const [{ data: contact }, { data: stage }, { data: activeJobs }] =
    await Promise.all([
      supabase
        .from("contacts")
        .select("id, name, phone_e164, document_number")
        .eq("id", lead.contact_id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .maybeSingle(),
      supabase
        .from("pipeline_stages")
        .select("id, name")
        .eq("id", lead.stage_id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .maybeSingle(),
      supabase
        .from("shalom_browser_jobs")
        .select("id, status")
        .eq("lead_id", leadId)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .in("status", ["PENDING", "CLAIMED"])
        .limit(1),
    ]);

  if (!contact) {
    return { error: "Contacto de la oportunidad no encontrado" };
  }

  const eligibility = canEnqueueShalomShipment({
    paymentStatus: lead.payment_status,
    stageName: stage?.name,
  });
  if (!eligibility.ok) {
    return { error: eligibility.reason };
  }

  if (activeJobs?.length) {
    return {
      error:
        "Ya hay un envío Shalom en cola o en proceso para esta oportunidad.",
    };
  }

  const origin = readFormText(formData, "origin");
  const destination = readFormText(formData, "destination");
  const formDocument = readFormText(formData, "recipientDocument");
  const documentCheck = requireDocumentForShalom(
    formDocument || contact.document_number,
  );
  if (!documentCheck.ok) {
    return { error: documentCheck.error };
  }

  const payload = buildCreateShipmentPayload({
    recipientName: contact.name,
    recipientPhoneE164: contact.phone_e164,
    recipientDocument: documentCheck.document,
    origin: origin || null,
    destination: destination || null,
    leadId: lead.id,
    contactId: contact.id,
    confirm: false,
  });

  const { error: insertError } = await supabase.from("shalom_browser_jobs").insert({
    organization_id: filter.organization_id,
    business_id: filter.business_id,
    lead_id: lead.id,
    job_type: "CREATE_SHIPMENT",
    status: "PENDING",
    payload,
  });

  if (insertError) {
    return { error: toUserFacingCrmError(insertError, "lead") };
  }

  revalidateCrmPaths(leadId, contact.id);
  return { success: "Envío Shalom encolado. El worker lo tomará cuando esté activo." };
}

/**
 * Guarda solo guía / clave / tracking Shalom sin reabrir el form completo.
 */
export async function updateLeadShalomFieldsAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const membership = await requireActiveMembership();
  const leadId = String(formData.get("leadId") ?? "");
  if (!leadId) {
    return { error: "Oportunidad no válida" };
  }

  const guide = parseOptionalText(
    readFormText(formData, "shalomGuide"),
    "Guía Shalom",
  );
  if (!guide.ok) return { error: guide.error };

  const key = parseOptionalText(
    readFormText(formData, "shalomKey"),
    "Clave Shalom",
  );
  if (!key.ok) return { error: key.error };

  const tracking = parseOptionalText(
    readFormText(formData, "shalomTracking"),
    "Tracking Shalom",
  );
  if (!tracking.ok) return { error: tracking.error };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .update({
      shalom_guide: guide.text,
      shalom_key: key.text,
      shalom_tracking: tracking.text,
    })
    .eq("id", leadId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id, contact_id");

  if (error) {
    return { error: toUserFacingCrmError(error, "lead") };
  }
  if (!data?.length) {
    return { error: "Oportunidad no encontrada o sin permiso" };
  }

  revalidateCrmPaths(leadId, data[0]?.contact_id);
  return { success: "Datos Shalom guardados" };
}
