"use server";

import { revalidatePath } from "next/cache";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { buildStageInsert, buildStageUpdate } from "@/lib/pipeline/payload";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export type StageActionState = {
  error?: string;
  success?: string;
};

function revalidatePipelinePaths() {
  revalidatePath("/pipeline");
  revalidatePath("/leads");
  revalidatePath("/dashboard");
}

export async function createStageAction(
  _prev: StageActionState,
  formData: FormData,
): Promise<StageActionState> {
  const membership = await requireActiveMembership();
  const pipelineId = String(formData.get("pipelineId") ?? "");
  const name = String(formData.get("name") ?? "");
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: existing, error: listError } = await supabase
    .from("pipeline_stages")
    .select("position")
    .eq("pipeline_id", pipelineId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("position", { ascending: false })
    .limit(1);

  if (listError) {
    return { error: toUserFacingCrmError(listError, "stage") };
  }

  const nextPosition = (existing?.[0]?.position ?? -1) + 1;
  const built = buildStageInsert(membership, {
    pipelineId,
    name,
    position: nextPosition,
  });
  if (!built.ok) {
    return { error: built.error };
  }

  const { error } = await supabase.from("pipeline_stages").insert(built.payload);
  if (error) {
    return { error: toUserFacingCrmError(error, "stage") };
  }

  revalidatePipelinePaths();
  return { success: "Etapa creada" };
}

export async function updateStageAction(
  _prev: StageActionState,
  formData: FormData,
): Promise<StageActionState> {
  const membership = await requireActiveMembership();
  const id = String(formData.get("id") ?? "");
  if (!id) {
    return { error: "Etapa no válida" };
  }

  const built = buildStageUpdate({
    name: String(formData.get("name") ?? ""),
  });
  if (!built.ok) {
    return { error: built.error };
  }

  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pipeline_stages")
    .update(built.payload)
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .select("id");

  if (error) {
    return { error: toUserFacingCrmError(error, "stage") };
  }
  if (!data?.length) {
    return { error: "Etapa no encontrada o sin permiso" };
  }

  revalidatePipelinePaths();
  return { success: "Etapa actualizada" };
}

/**
 * Aplica la plantilla Yape (Lead → … → Entregado) al embudo del negocio.
 * Requiere migración `20261214060000_yape_pipeline_payment_fields.sql`.
 */
export async function applyYapeTemplateAction(
  _prev: StageActionState,
  formData: FormData,
): Promise<StageActionState> {
  await requireActiveMembership();
  const pipelineId = String(formData.get("pipelineId") ?? "");
  if (!pipelineId) {
    return { error: "Embudo no válido" };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_yape_pipeline_template", {
    p_pipeline_id: pipelineId,
  });

  if (error) {
    return { error: toUserFacingCrmError(error, "stage") };
  }

  revalidatePipelinePaths();
  return {
    success:
      "Plantilla Yape aplicada (Lead → Adelanto → Shalom → Saldo → Entregado)",
  };
}
