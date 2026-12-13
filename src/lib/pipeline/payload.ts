import { assertTenantScope, type TenantScope } from "@/lib/tenant/scope";

export type StageWriteInput = {
  pipelineId: string;
  name: string;
  position?: number;
};

export type StageInsertPayload = {
  organization_id: string;
  business_id: string;
  pipeline_id: string;
  name: string;
  position: number;
};

export type StageUpdatePayload = {
  name: string;
  position?: number;
};

export function buildStageInsert(
  scope: TenantScope,
  input: StageWriteInput,
): { ok: true; payload: StageInsertPayload } | { ok: false; error: string } {
  const tenant = assertTenantScope(scope);
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: "El nombre de la etapa es obligatorio" };
  }
  if (!input.pipelineId) {
    return { ok: false, error: "El embudo es obligatorio" };
  }

  const position =
    typeof input.position === "number" && Number.isFinite(input.position)
      ? Math.max(0, Math.floor(input.position))
      : 0;

  return {
    ok: true,
    payload: {
      organization_id: tenant.organizationId,
      business_id: tenant.businessId,
      pipeline_id: input.pipelineId,
      name,
      position,
    },
  };
}

export function buildStageUpdate(
  input: Pick<StageWriteInput, "name"> & { position?: number },
): { ok: true; payload: StageUpdatePayload } | { ok: false; error: string } {
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: "El nombre de la etapa es obligatorio" };
  }

  const payload: StageUpdatePayload = { name };
  if (typeof input.position === "number" && Number.isFinite(input.position)) {
    payload.position = Math.max(0, Math.floor(input.position));
  }
  return { ok: true, payload };
}
