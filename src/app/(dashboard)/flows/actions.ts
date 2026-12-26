"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import {
  buildMediaObjectPath,
  validateMediaFile,
} from "@/lib/flows/media";
import {
  buildFlowInsert,
  buildFlowUpdate,
  buildStepInsert,
  buildStepUpdate,
  moveStepOrder,
} from "@/lib/flows/payload";
import {
  FLOWS_SCHEMA_MISSING_MESSAGE,
  isMissingFlowsSchemaError,
} from "@/lib/flows/schema";
import {
  removeFlowMedia,
  uploadFlowMedia,
} from "@/lib/flows/storage";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";
import type { MessageFlowMediaKind, MessageFlowStepRow } from "@/types/database";

export type FlowActionState = {
  error?: string;
  success?: string;
};

function revalidateFlowPaths(flowId?: string) {
  revalidatePath("/flows");
  revalidatePath("/leads");
  revalidatePath("/contacts");
  if (flowId) {
    revalidatePath(`/flows/${flowId}`);
    revalidatePath(`/flows/${flowId}/usar`);
  }
}

function schemaOrCrmError(error: unknown, entity: "flow" | "flow_step"): string {
  if (isMissingFlowsSchemaError(error)) {
    return FLOWS_SCHEMA_MISSING_MESSAGE;
  }
  return toUserFacingCrmError(error, entity);
}

function readMediaFile(formData: FormData): File | null {
  const raw = formData.get("media");
  if (!raw || typeof raw === "string") return null;
  if (!(raw instanceof File) || raw.size <= 0) return null;
  return raw;
}

async function uploadStepFile(input: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  organizationId: string;
  businessId: string;
  flowId: string;
  stepId: string;
  file: File;
}): Promise<
  | { ok: true; kind: MessageFlowMediaKind; mime: string; path: string }
  | { ok: false; error: string }
> {
  const validated = validateMediaFile({
    mime: input.file.type,
    size: input.file.size,
    name: input.file.name,
  });
  if (!validated.ok) return validated;

  const builtPath = buildMediaObjectPath({
    organizationId: input.organizationId,
    businessId: input.businessId,
    flowId: input.flowId,
    stepId: input.stepId,
    fileName: input.file.name,
    uniqueId: crypto.randomUUID(),
  });
  if (!builtPath.ok) return builtPath;

  const bytes = await input.file.arrayBuffer();
  const uploaded = await uploadFlowMedia(input.supabase, {
    path: builtPath.path,
    bytes,
    contentType: validated.mime,
  });
  if (!uploaded.ok) {
    if (isMissingFlowsSchemaError({ message: uploaded.error })) {
      return { ok: false, error: FLOWS_SCHEMA_MISSING_MESSAGE };
    }
    return {
      ok: false,
      error: "No se pudo subir el archivo. Revisa el tipo y el tamaño, e inténtalo de nuevo.",
    };
  }

  return {
    ok: true,
    kind: validated.kind,
    mime: validated.mime,
    path: builtPath.path,
  };
}

export async function createFlowAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const built = buildFlowInsert(membership, {
    name: String(formData.get("name") ?? ""),
  });
  if (!built.ok) return { error: built.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_flows")
    .insert(built.payload)
    .select("id")
    .maybeSingle();

  if (error) {
    return { error: schemaOrCrmError(error, "flow") };
  }
  if (!data?.id) {
    return { error: "No se pudo crear el flujo" };
  }

  revalidateFlowPaths(data.id);
  redirect(`/flows/${data.id}`);
}

export async function setActiveFlowAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  const activate = String(formData.get("activate") ?? "") === "1";
  if (!id) return { error: "Flujo no válido" };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const now = new Date().toISOString();

  const { error: clearError } = await supabase
    .from("message_flows")
    .update({ is_active: false, updated_at: now })
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .eq("is_active", true);

  if (clearError) return { error: schemaOrCrmError(clearError, "flow") };

  if (activate) {
    const { data, error } = await supabase
      .from("message_flows")
      .update({ is_active: true, updated_at: now })
      .eq("id", id)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .select("id");
    if (error) return { error: schemaOrCrmError(error, "flow") };
    if (!data?.length) return { error: "Flujo no encontrado o sin permiso" };
  }

  revalidateFlowPaths(id);
  revalidatePath("/whatsapp");
  return {
    success: activate
      ? "Este flujo responderá automáticamente por WhatsApp"
      : "El flujo ya no responde automáticamente",
  };
}

export async function updateFlowAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Flujo no válido" };

  const built = buildFlowUpdate({
    name: String(formData.get("name") ?? ""),
  });
  if (!built.ok) return { error: built.error };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_flows")
    .update({ ...built.payload, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) return { error: schemaOrCrmError(error, "flow") };
  if (!data?.length) return { error: "Flujo no encontrado o sin permiso" };

  revalidateFlowPaths(id);
  return { success: "Flujo actualizado" };
}

export async function deleteFlowAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Flujo no válido" };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: steps, error: stepsError } = await supabase
    .from("message_flow_steps")
    .select("media_path")
    .eq("flow_id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id);

  if (stepsError) return { error: schemaOrCrmError(stepsError, "flow") };

  const { data, error } = await supabase
    .from("message_flows")
    .delete()
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) return { error: schemaOrCrmError(error, "flow") };
  if (!data?.length) return { error: "Flujo no encontrado o sin permiso" };

  const paths = (steps ?? [])
    .map((row) => row.media_path)
    .filter((path): path is string => Boolean(path));
  await removeFlowMedia(
    supabase,
    paths,
    filter.organization_id,
    filter.business_id,
  );

  revalidateFlowPaths(id);
  redirect("/flows");
}

async function loadOwnedFlow(
  supabase: Awaited<ReturnType<typeof createClient>>,
  filter: { organization_id: string; business_id: string },
  flowId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("message_flows")
    .select("id")
    .eq("id", flowId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();
  if (error) return { ok: false, error: schemaOrCrmError(error, "flow") };
  if (!data) return { ok: false, error: "Flujo no encontrado o sin permiso" };
  return { ok: true };
}

export async function createStepAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const flowId = String(formData.get("flowId") ?? "");
  if (!flowId) return { error: "Flujo no válido" };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const owned = await loadOwnedFlow(supabase, filter, flowId);
  if (!owned.ok) return { error: owned.error };

  const { data: last, error: lastError } = await supabase
    .from("message_flow_steps")
    .select("position")
    .eq("flow_id", flowId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("position", { ascending: false })
    .limit(1);

  if (lastError) return { error: schemaOrCrmError(lastError, "flow_step") };

  const position = (last?.[0]?.position ?? -1) + 1;
  const bodyText = String(formData.get("bodyText") ?? "");
  const file = readMediaFile(formData);
  const stepId = crypto.randomUUID();

  let mediaKind: MessageFlowMediaKind | null = null;
  let mediaPath: string | null = null;
  let mediaMime: string | null = null;

  if (file) {
    const uploaded = await uploadStepFile({
      supabase,
      organizationId: filter.organization_id,
      businessId: filter.business_id,
      flowId,
      stepId,
      file,
    });
    if (!uploaded.ok) return { error: uploaded.error };
    mediaKind = uploaded.kind;
    mediaPath = uploaded.path;
    mediaMime = uploaded.mime;
  }

  const built = buildStepInsert(membership, {
    flowId,
    position,
    bodyText,
    mediaKind,
    mediaPath,
    mediaMime,
  });
  if (!built.ok) {
    if (mediaPath) {
      await removeFlowMedia(
        supabase,
        [mediaPath],
        filter.organization_id,
        filter.business_id,
      );
    }
    return { error: built.error };
  }

  const { error } = await supabase.from("message_flow_steps").insert({
    id: stepId,
    ...built.payload,
  });
  if (error) {
    if (mediaPath) {
      await removeFlowMedia(
        supabase,
        [mediaPath],
        filter.organization_id,
        filter.business_id,
      );
    }
    return { error: schemaOrCrmError(error, "flow_step") };
  }

  revalidateFlowPaths(flowId);
  return { success: "Paso agregado" };
}

export async function updateStepAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  if (!id || !flowId) return { error: "Paso no válido" };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: existing, error: loadError } = await supabase
    .from("message_flow_steps")
    .select("*")
    .eq("id", id)
    .eq("flow_id", flowId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (loadError) return { error: schemaOrCrmError(loadError, "flow_step") };
  if (!existing) return { error: "Paso no encontrado o sin permiso" };

  const step = existing as MessageFlowStepRow;
  const bodyText = String(formData.get("bodyText") ?? "");
  const removeMedia = String(formData.get("removeMedia") ?? "") === "1";
  const file = readMediaFile(formData);

  let mediaKind = step.media_kind;
  let mediaPath = step.media_path;
  let mediaMime = step.media_mime;
  const previousPath = step.media_path;

  if (file) {
    const uploaded = await uploadStepFile({
      supabase,
      organizationId: filter.organization_id,
      businessId: filter.business_id,
      flowId,
      stepId: id,
      file,
    });
    if (!uploaded.ok) return { error: uploaded.error };
    mediaKind = uploaded.kind;
    mediaPath = uploaded.path;
    mediaMime = uploaded.mime;
  } else if (removeMedia) {
    mediaKind = null;
    mediaPath = null;
    mediaMime = null;
  }

  const built = buildStepUpdate({
    bodyText,
    mediaKind,
    mediaPath,
    mediaMime,
  });
  if (!built.ok) {
    if (file && mediaPath && mediaPath !== previousPath) {
      await removeFlowMedia(
        supabase,
        [mediaPath],
        filter.organization_id,
        filter.business_id,
      );
    }
    return { error: built.error };
  }

  const { data, error } = await supabase
    .from("message_flow_steps")
    .update({ ...built.payload, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) {
    if (file && mediaPath && mediaPath !== previousPath) {
      await removeFlowMedia(
        supabase,
        [mediaPath],
        filter.organization_id,
        filter.business_id,
      );
    }
    return { error: schemaOrCrmError(error, "flow_step") };
  }
  if (!data?.length) return { error: "Paso no encontrado o sin permiso" };

  if (previousPath && previousPath !== mediaPath) {
    await removeFlowMedia(
      supabase,
      [previousPath],
      filter.organization_id,
      filter.business_id,
    );
  }

  revalidateFlowPaths(flowId);
  return { success: "Paso actualizado" };
}

export async function deleteStepAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  if (!id || !flowId) return { error: "Paso no válido" };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: existing, error: loadError } = await supabase
    .from("message_flow_steps")
    .select("id, media_path")
    .eq("id", id)
    .eq("flow_id", flowId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (loadError) return { error: schemaOrCrmError(loadError, "flow_step") };
  if (!existing) return { error: "Paso no encontrado o sin permiso" };

  const { data, error } = await supabase
    .from("message_flow_steps")
    .delete()
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) return { error: schemaOrCrmError(error, "flow_step") };
  if (!data?.length) return { error: "Paso no encontrado o sin permiso" };

  if (existing.media_path) {
    await removeFlowMedia(
      supabase,
      [existing.media_path],
      filter.organization_id,
      filter.business_id,
    );
  }

  const { data: remaining } = await supabase
    .from("message_flow_steps")
    .select("id")
    .eq("flow_id", flowId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (remaining) {
    for (let i = 0; i < remaining.length; i += 1) {
      await supabase
        .from("message_flow_steps")
        .update({ position: i, updated_at: new Date().toISOString() })
        .eq("id", remaining[i]!.id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id);
    }
  }

  revalidateFlowPaths(flowId);
  return { success: "Paso eliminado" };
}

export async function moveStepAction(
  _prev: FlowActionState,
  formData: FormData,
): Promise<FlowActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  const flowId = String(formData.get("flowId") ?? "");
  const directionRaw = String(formData.get("direction") ?? "");
  const direction = directionRaw === "up" || directionRaw === "down" ? directionRaw : null;
  if (!id || !flowId || !direction) return { error: "Paso no válido" };

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: steps, error } = await supabase
    .from("message_flow_steps")
    .select("id")
    .eq("flow_id", flowId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) return { error: schemaOrCrmError(error, "flow_step") };
  const orderedIds = (steps ?? []).map((row) => row.id);
  const moved = moveStepOrder(orderedIds, id, direction);
  if (!moved.ok) return { error: moved.error };

  for (let i = 0; i < moved.orderedIds.length; i += 1) {
    const { error: updateError } = await supabase
      .from("message_flow_steps")
      .update({ position: i, updated_at: new Date().toISOString() })
      .eq("id", moved.orderedIds[i]!)
      .eq("flow_id", flowId)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id);
    if (updateError) return { error: schemaOrCrmError(updateError, "flow_step") };
  }

  revalidateFlowPaths(flowId);
  return { success: "Orden actualizado" };
}