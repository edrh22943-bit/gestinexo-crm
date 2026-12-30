import { isMediaKind, type MediaKind } from "@/lib/flows/media";
import {
  firstStepMediaFields,
  normalizeStepMediaItems,
  type StepMediaWrite,
} from "@/lib/flows/step-media";
import { assertTenantScope, type TenantScope } from "@/lib/tenant/scope";

export type FlowWriteInput = {
  name: string;
};

export type FlowInsertPayload = {
  organization_id: string;
  business_id: string;
  name: string;
};

export type FlowUpdatePayload = {
  name: string;
};

export type StepWriteInput = {
  flowId: string;
  position?: number;
  bodyText?: string | null;
  mediaKind?: string | null;
  mediaPath?: string | null;
  mediaMime?: string | null;
  mediaItems?: Array<{
    kind?: string | null;
    path?: string | null;
    mime?: string | null;
  }>;
};

export type StepInsertPayload = {
  organization_id: string;
  business_id: string;
  flow_id: string;
  position: number;
  body_text: string | null;
  media_kind: MediaKind | null;
  media_path: string | null;
  media_mime: string | null;
};

export type StepUpdatePayload = {
  body_text: string | null;
  media_kind: MediaKind | null;
  media_path: string | null;
  media_mime: string | null;
};

const NAME_MAX = 120;
const BODY_MAX = 4096;

export function normalizeFlowName(name: string): string {
  return name.trim();
}

export function normalizeStepBody(
  text: string | null | undefined,
): string | null {
  const trimmed = (text ?? "").trim();
  return trimmed ? trimmed : null;
}

export function buildFlowInsert(
  scope: TenantScope,
  input: FlowWriteInput,
): { ok: true; payload: FlowInsertPayload } | { ok: false; error: string } {
  const tenant = assertTenantScope(scope);
  const name = normalizeFlowName(input.name);
  if (!name) {
    return { ok: false, error: "El nombre del flujo es obligatorio" };
  }
  if (name.length > NAME_MAX) {
    return { ok: false, error: "El nombre del flujo es demasiado largo" };
  }
  return {
    ok: true,
    payload: {
      organization_id: tenant.organizationId,
      business_id: tenant.businessId,
      name,
    },
  };
}

export function buildFlowUpdate(
  input: FlowWriteInput,
): { ok: true; payload: FlowUpdatePayload } | { ok: false; error: string } {
  const name = normalizeFlowName(input.name);
  if (!name) {
    return { ok: false, error: "El nombre del flujo es obligatorio" };
  }
  if (name.length > NAME_MAX) {
    return { ok: false, error: "El nombre del flujo es demasiado largo" };
  }
  return { ok: true, payload: { name } };
}

function resolveStepContent(input: StepWriteInput):
  | {
      ok: true;
      body_text: string | null;
      media_kind: MediaKind | null;
      media_path: string | null;
      media_mime: string | null;
      media_items: StepMediaWrite[];
    }
  | { ok: false; error: string } {
  const body = normalizeStepBody(input.bodyText);
  if (body && body.length > BODY_MAX) {
    return { ok: false, error: "El texto del paso es demasiado largo" };
  }

  let mediaItems: StepMediaWrite[] = [];
  if (input.mediaItems && input.mediaItems.length > 0) {
    const normalized = normalizeStepMediaItems(input.mediaItems);
    if (!normalized.ok) return normalized;
    mediaItems = normalized.items;
  } else {
    const mediaPath = (input.mediaPath ?? "").trim() || null;
    const mediaMime = (input.mediaMime ?? "").trim() || null;
    const kindRaw = (input.mediaKind ?? "").trim() || null;

    if (!mediaPath && (kindRaw || mediaMime)) {
      return { ok: false, error: "Falta el archivo del paso" };
    }

    if (mediaPath) {
      if (!isMediaKind(kindRaw)) {
        return { ok: false, error: "El archivo debe ser una imagen o un video" };
      }
      mediaItems = [{ kind: kindRaw, path: mediaPath, mime: mediaMime }];
    }
  }

  const first = firstStepMediaFields(mediaItems);

  if (!body && mediaItems.length === 0) {
    return {
      ok: false,
      error: "Cada paso necesita texto, una imagen o un video",
    };
  }

  return {
    ok: true,
    body_text: body,
    media_kind: first.mediaKind,
    media_path: first.mediaPath,
    media_mime: first.mediaMime,
    media_items: mediaItems,
  };
}

export function buildStepInsert(
  scope: TenantScope,
  input: StepWriteInput,
): { ok: true; payload: StepInsertPayload } | { ok: false; error: string } {
  const tenant = assertTenantScope(scope);
  const flowId = input.flowId.trim();
  if (!flowId) {
    return { ok: false, error: "Flujo no válido" };
  }
  const position =
    typeof input.position === "number" && Number.isFinite(input.position)
      ? Math.max(0, Math.floor(input.position))
      : 0;

  const content = resolveStepContent(input);
  if (!content.ok) return content;

  return {
    ok: true,
    payload: {
      organization_id: tenant.organizationId,
      business_id: tenant.businessId,
      flow_id: flowId,
      position,
      body_text: content.body_text,
      media_kind: content.media_kind,
      media_path: content.media_path,
      media_mime: content.media_mime,
    },
  };
}

export function buildStepUpdate(
  input: Omit<StepWriteInput, "flowId" | "position">,
): { ok: true; payload: StepUpdatePayload } | { ok: false; error: string } {
  const content = resolveStepContent({ flowId: "unused", ...input });
  if (!content.ok) return content;
  return {
    ok: true,
    payload: {
      body_text: content.body_text,
      media_kind: content.media_kind,
      media_path: content.media_path,
      media_mime: content.media_mime,
    },
  };
}

export function moveStepOrder(
  orderedIds: readonly string[],
  stepId: string,
  direction: "up" | "down",
): { ok: true; orderedIds: string[] } | { ok: false; error: string } {
  const index = orderedIds.indexOf(stepId);
  if (index < 0) {
    return { ok: false, error: "Paso no encontrado" };
  }
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= orderedIds.length) {
    return { ok: false, error: "El paso ya está en el extremo del flujo" };
  }
  const next = [...orderedIds];
  const current = next[index]!;
  next[index] = next[swapWith]!;
  next[swapWith] = current;
  return { ok: true, orderedIds: next };
}
