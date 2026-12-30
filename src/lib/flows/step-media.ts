import { isMediaKind, type MediaKind } from "@/lib/flows/media";

/** Tope por paso para no saturar el formulario ni el envío por WhatsApp. */
export const MAX_STEP_MEDIA_FILES = 12;

export const STEP_MEDIA_TABLE = "message_flow_step_media";

export const FLOWS_MULTI_MEDIA_SCHEMA_MESSAGE =
  "Para guardar varios archivos en un paso hay que aplicar la migración de base de datos de archivos de flujo. Sin ella el paso sigue aceptando un solo archivo.";

export type StepMediaItem = {
  kind: MediaKind;
  path: string;
  mime: string | null;
};

export type StepMediaRecord = StepMediaItem & {
  id: string;
  stepId: string;
  position: number;
};

export type StepMediaWrite = {
  kind: MediaKind;
  path: string;
  mime: string | null;
};

export function firstStepMediaFields(items: readonly StepMediaWrite[]): {
  mediaKind: MediaKind | null;
  mediaPath: string | null;
  mediaMime: string | null;
} {
  const first = items[0];
  if (!first) {
    return { mediaKind: null, mediaPath: null, mediaMime: null };
  }
  return {
    mediaKind: first.kind,
    mediaPath: first.path,
    mediaMime: first.mime,
  };
}

export function normalizeStepMediaItems(
  items: readonly {
    kind?: string | null;
    path?: string | null;
    mime?: string | null;
  }[],
): { ok: true; items: StepMediaWrite[] } | { ok: false; error: string } {
  if (items.length > MAX_STEP_MEDIA_FILES) {
    return {
      ok: false,
      error: `Cada paso admite hasta ${MAX_STEP_MEDIA_FILES} archivos.`,
    };
  }

  const normalized: StepMediaWrite[] = [];
  for (const item of items) {
    const path = (item.path ?? "").trim();
    const mime = (item.mime ?? "").trim() || null;
    const kindRaw = (item.kind ?? "").trim();
    if (!path) {
      return { ok: false, error: "Falta el archivo del paso" };
    }
    if (!isMediaKind(kindRaw)) {
      return { ok: false, error: "El archivo debe ser una imagen o un video" };
    }
    normalized.push({ kind: kindRaw, path, mime });
  }
  return { ok: true, items: normalized };
}

export function readMediaFiles(formData: FormData): File[] {
  const files: File[] = [];
  for (const raw of formData.getAll("media")) {
    if (!raw || typeof raw === "string") continue;
    if (!(raw instanceof File) || raw.size <= 0) continue;
    files.push(raw);
  }
  return files;
}

export function readRemoveMediaIds(formData: FormData): string[] {
  const ids: string[] = [];
  for (const raw of formData.getAll("removeMediaId")) {
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (id) ids.push(id);
  }
  return ids;
}

export function planStepMediaUpdate(input: {
  existing: readonly StepMediaRecord[];
  removeIds: readonly string[];
  uploaded: readonly StepMediaWrite[];
}):
  | {
      ok: true;
      kept: StepMediaRecord[];
      removed: StepMediaRecord[];
      next: Array<StepMediaRecord | StepMediaWrite>;
    }
  | { ok: false; error: string } {
  const remove = new Set(input.removeIds);
  const kept: StepMediaRecord[] = [];
  const removed: StepMediaRecord[] = [];
  const ordered = [...input.existing].sort((a, b) => a.position - b.position);

  for (const item of ordered) {
    if (remove.has(item.id)) removed.push(item);
    else kept.push(item);
  }

  const next = [...kept, ...input.uploaded];
  if (next.length > MAX_STEP_MEDIA_FILES) {
    return {
      ok: false,
      error: `Cada paso admite hasta ${MAX_STEP_MEDIA_FILES} archivos.`,
    };
  }

  return { ok: true, kept, removed, next };
}

export function legacyMediaId(stepId: string): string {
  return `legacy:${stepId}`;
}

export function isLegacyMediaId(id: string, stepId: string): boolean {
  return id === legacyMediaId(stepId);
}
