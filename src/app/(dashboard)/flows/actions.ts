"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import {
  loadFlowStepMedia,
  mediaForStep,
} from "@/lib/flows/load-step-media";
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
  firstStepMediaFields,
  FLOWS_MULTI_MEDIA_SCHEMA_MESSAGE,
  isLegacyMediaId,
  MAX_STEP_MEDIA_FILES,
  planStepMediaUpdate,
  readMediaFiles,
  readRemoveMediaIds,
  type StepMediaRecord,
  type StepMediaWrite,
} from "@/lib/flows/step-media";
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

async function uploadStepFiles(input: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  organizationId: string;
  businessId: string;
  flowId: string;
  stepId: string;
  files: File[];
}): Promise<
  | { ok: true; items: StepMediaWrite[] }
  | { ok: false; error: string; uploadedPaths: string[] }
> {
  const items: StepMediaWrite[] = [];
  const uploadedPaths: string[] = [];
  for (const file of input.files) {
    const uploaded = await uploadStepFile({
      supabase: input.supabase,
      organizationId: input.organizationId,
      businessId: input.businessId,
      flowId: input.flowId,
      stepId: input.stepId,
      file,
    });
    if (!uploaded.ok) {
      return { ok: false, error: uploaded.error, uploadedPaths };
    }
    uploadedPaths.push(uploaded.path);
    items.push({
      kind: uploaded.kind,
      path: uploaded.path,
      mime: uploaded.mime,
    });
  }
  return { ok: true, items };
}

async function insertStepMediaRows(input: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  organizationId: string;
  businessId: string;
  flowId: string;
  stepId: string;
  items: StepMediaWrite[];
  startPosition?: number;
}): Promise<{ ok: true } | { ok: false; error: unknown }> {
  if (input.items.length === 0) return { ok: true };
  const start = input.startPosition ?? 0;
  const rows = input.items.map((item, index) => ({
    organization_id: input.organizationId,
    business_id: input.businessId,
    flow_id: input.flowId,
    step_id: input.stepId,
    position: start + index,
    media_kind: item.kind,
    media_path: item.path,
    media_mime: item.mime,
  }));
  const { error } = await input.supabase
    .from("message_flow_step_media")
    .insert(rows);
  if (error) return { ok: false, error };
  return { ok: true };
}

async function collectStepMediaPaths(input: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  organizationId: string;
  businessId: string;
  flowId: string;
  steps: Array<Pick<MessageFlowStepRow, "id" | "media_kind" | "media_path" | "media_mime">>;
}): Promise<string[]> {
  const loaded = await loadFlowStepMedia(input.supabase, {
    flowId: input.flowId,
    organizationId: input.organizationId,
    businessId: input.businessId,
  });
  const paths = new Set<string>();
  for (const step of input.steps) {
    const items = loaded.ok
      ? mediaForStep(step, loaded.byStepId)
      : mediaForStep(step, new Map());
    for (const item of items) paths.add(item.path);
    if (step.media_path) paths.add(step.media_path);
  }
  return [...paths];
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
    .select("id, media_kind, media_path, media_mime")
    .eq("flow_id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id);

  if (stepsError) return { error: schemaOrCrmError(stepsError, "flow") };

  const paths = await collectStepMediaPaths({
    supabase,
    organizationId: filter.organization_id,
    businessId: filter.business_id,
    flowId: id,
    steps: (steps ?? []) as Array<
      Pick<MessageFlowStepRow, "id" | "media_kind" | "media_path" | "media_mime">
    >,
  });

  const { data, error } = await supabase
    .from("message_flows")
    .delete()
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) return { error: schemaOrCrmError(error, "flow") };
  if (!data?.length) return { error: "Flujo no encontrado o sin permiso" };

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
  const files = readMediaFiles(formData);
  const stepId = crypto.randomUUID();

  if (files.length > MAX_STEP_MEDIA_FILES) {
    return {
      error: `Cada paso admite hasta ${MAX_STEP_MEDIA_FILES} archivos.`,
    };
  }

  const mediaTable = await loadFlowStepMedia(supabase, {
    flowId,
    organizationId: filter.organization_id,
    businessId: filter.business_id,
  });
  if (!mediaTable.ok) {
    return { error: schemaOrCrmError({ message: mediaTable.error }, "flow_step") };
  }
  if (!mediaTable.tableReady && files.length > 1) {
    return { error: FLOWS_MULTI_MEDIA_SCHEMA_MESSAGE };
  }

  let uploadedItems: StepMediaWrite[] = [];
  if (files.length > 0) {
    const uploaded = await uploadStepFiles({
      supabase,
      organizationId: filter.organization_id,
      businessId: filter.business_id,
      flowId,
      stepId,
      files,
    });
    if (!uploaded.ok) {
      if (uploaded.uploadedPaths.length > 0) {
        await removeFlowMedia(
          supabase,
          uploaded.uploadedPaths,
          filter.organization_id,
          filter.business_id,
        );
      }
      return { error: uploaded.error };
    }
    uploadedItems = uploaded.items;
  }

  const first = firstStepMediaFields(uploadedItems);
  const uploadedPaths = uploadedItems.map((item) => item.path);

  const built = buildStepInsert(membership, {
    flowId,
    position,
    bodyText,
    mediaKind: first.mediaKind,
    mediaPath: first.mediaPath,
    mediaMime: first.mediaMime,
    mediaItems: uploadedItems,
  });
  if (!built.ok) {
    if (uploadedPaths.length > 0) {
      await removeFlowMedia(
        supabase,
        uploadedPaths,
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
    if (uploadedPaths.length > 0) {
      await removeFlowMedia(
        supabase,
        uploadedPaths,
        filter.organization_id,
        filter.business_id,
      );
    }
    return { error: schemaOrCrmError(error, "flow_step") };
  }

  if (mediaTable.tableReady && uploadedItems.length > 0) {
    const inserted = await insertStepMediaRows({
      supabase,
      organizationId: filter.organization_id,
      businessId: filter.business_id,
      flowId,
      stepId,
      items: uploadedItems,
    });
    if (!inserted.ok) {
      await supabase
        .from("message_flow_steps")
        .delete()
        .eq("id", stepId)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id);
      await removeFlowMedia(
        supabase,
        uploadedPaths,
        filter.organization_id,
        filter.business_id,
      );
      return { error: schemaOrCrmError(inserted.error, "flow_step") };
    }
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
  const files = readMediaFiles(formData);
  const removeIds = readRemoveMediaIds(formData);
  const removeLegacy =
    String(formData.get("removeMedia") ?? "") === "1" ||
    removeIds.some((mediaId) => isLegacyMediaId(mediaId, id));

  if (files.length > MAX_STEP_MEDIA_FILES) {
    return {
      error: `Cada paso admite hasta ${MAX_STEP_MEDIA_FILES} archivos.`,
    };
  }

  const loadedMedia = await loadFlowStepMedia(supabase, {
    flowId,
    organizationId: filter.organization_id,
    businessId: filter.business_id,
  });
  if (!loadedMedia.ok) {
    return { error: schemaOrCrmError({ message: loadedMedia.error }, "flow_step") };
  }
  if (!loadedMedia.tableReady && files.length > 1) {
    return { error: FLOWS_MULTI_MEDIA_SCHEMA_MESSAGE };
  }

  const existingItems: StepMediaRecord[] = loadedMedia.tableReady
    ? mediaForStep(step, loadedMedia.byStepId)
    : mediaForStep(step, new Map());

  const planned = planStepMediaUpdate({
    existing: existingItems,
    removeIds: removeLegacy
      ? [...removeIds, ...existingItems.filter((item) => isLegacyMediaId(item.id, id)).map((item) => item.id)]
      : removeIds,
    uploaded: [],
  });
  if (!planned.ok) return { error: planned.error };

  if (planned.kept.length + files.length > MAX_STEP_MEDIA_FILES) {
    return {
      error: `Cada paso admite hasta ${MAX_STEP_MEDIA_FILES} archivos.`,
    };
  }
  if (!loadedMedia.tableReady && planned.kept.length + files.length > 1) {
    return { error: FLOWS_MULTI_MEDIA_SCHEMA_MESSAGE };
  }

  let uploadedItems: StepMediaWrite[] = [];
  if (files.length > 0) {
    const uploaded = await uploadStepFiles({
      supabase,
      organizationId: filter.organization_id,
      businessId: filter.business_id,
      flowId,
      stepId: id,
      files,
    });
    if (!uploaded.ok) {
      if (uploaded.uploadedPaths.length > 0) {
        await removeFlowMedia(
          supabase,
          uploaded.uploadedPaths,
          filter.organization_id,
          filter.business_id,
        );
      }
      return { error: uploaded.error };
    }
    uploadedItems = uploaded.items;
  }

  const nextItems: StepMediaWrite[] = [
    ...planned.kept.map((item) => ({
      kind: item.kind,
      path: item.path,
      mime: item.mime,
    })),
    ...uploadedItems,
  ];
  const first = firstStepMediaFields(nextItems);
  const uploadedPaths = uploadedItems.map((item) => item.path);

  const built = buildStepUpdate({
    bodyText,
    mediaKind: first.mediaKind,
    mediaPath: first.mediaPath,
    mediaMime: first.mediaMime,
    mediaItems: nextItems,
  });
  if (!built.ok) {
    if (uploadedPaths.length > 0) {
      await removeFlowMedia(
        supabase,
        uploadedPaths,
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
    if (uploadedPaths.length > 0) {
      await removeFlowMedia(
        supabase,
        uploadedPaths,
        filter.organization_id,
        filter.business_id,
      );
    }
    return { error: schemaOrCrmError(error, "flow_step") };
  }
  if (!data?.length) return { error: "Paso no encontrado o sin permiso" };

  if (loadedMedia.tableReady) {
    const removedRealIds = planned.removed
      .map((item) => item.id)
      .filter((mediaId) => !isLegacyMediaId(mediaId, id));
    if (removedRealIds.length > 0) {
      const { error: deleteError } = await supabase
        .from("message_flow_step_media")
        .delete()
        .eq("step_id", id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id)
        .in("id", removedRealIds);
      if (deleteError) {
        return { error: schemaOrCrmError(deleteError, "flow_step") };
      }
    }

    const remainingReal = planned.kept.filter(
      (item) => !isLegacyMediaId(item.id, id),
    );
    const keptLegacy = planned.kept.find((item) =>
      isLegacyMediaId(item.id, id),
    );

    for (let i = 0; i < remainingReal.length; i += 1) {
      const { error: tempError } = await supabase
        .from("message_flow_step_media")
        .update({ position: 1000 + i })
        .eq("id", remainingReal[i]!.id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id);
      if (tempError) {
        return { error: schemaOrCrmError(tempError, "flow_step") };
      }
    }

    let nextPosition = 0;
    if (keptLegacy) {
      const inserted = await insertStepMediaRows({
        supabase,
        organizationId: filter.organization_id,
        businessId: filter.business_id,
        flowId,
        stepId: id,
        items: [
          {
            kind: keptLegacy.kind,
            path: keptLegacy.path,
            mime: keptLegacy.mime,
          },
        ],
        startPosition: 0,
      });
      if (!inserted.ok) {
        return { error: schemaOrCrmError(inserted.error, "flow_step") };
      }
      nextPosition = 1;
    }

    for (let i = 0; i < remainingReal.length; i += 1) {
      const { error: positionError } = await supabase
        .from("message_flow_step_media")
        .update({ position: nextPosition + i })
        .eq("id", remainingReal[i]!.id)
        .eq("organization_id", filter.organization_id)
        .eq("business_id", filter.business_id);
      if (positionError) {
        return { error: schemaOrCrmError(positionError, "flow_step") };
      }
    }
    nextPosition += remainingReal.length;

    if (uploadedItems.length > 0) {
      const inserted = await insertStepMediaRows({
        supabase,
        organizationId: filter.organization_id,
        businessId: filter.business_id,
        flowId,
        stepId: id,
        items: uploadedItems,
        startPosition: nextPosition,
      });
      if (!inserted.ok) {
        await removeFlowMedia(
          supabase,
          uploadedPaths,
          filter.organization_id,
          filter.business_id,
        );
        return { error: schemaOrCrmError(inserted.error, "flow_step") };
      }
    }
  }

  const removedPaths = planned.removed.map((item) => item.path);
  if (removedPaths.length > 0) {
    await removeFlowMedia(
      supabase,
      removedPaths,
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
    .select("id, media_kind, media_path, media_mime")
    .eq("id", id)
    .eq("flow_id", flowId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (loadError) return { error: schemaOrCrmError(loadError, "flow_step") };
  if (!existing) return { error: "Paso no encontrado o sin permiso" };

  const paths = await collectStepMediaPaths({
    supabase,
    organizationId: filter.organization_id,
    businessId: filter.business_id,
    flowId,
    steps: [
      existing as Pick<
        MessageFlowStepRow,
        "id" | "media_kind" | "media_path" | "media_mime"
      >,
    ],
  });

  const { data, error } = await supabase
    .from("message_flow_steps")
    .delete()
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) return { error: schemaOrCrmError(error, "flow_step") };
  if (!data?.length) return { error: "Paso no encontrado o sin permiso" };

  if (paths.length > 0) {
    await removeFlowMedia(
      supabase,
      paths,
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