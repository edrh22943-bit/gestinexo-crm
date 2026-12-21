/** Validación de imagen/video para pasos de flujo (límites tipo WhatsApp). */

export const MESSAGE_FLOW_MEDIA_BUCKET = "message-flow-media";

export const IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 16 * 1024 * 1024;

export type MediaKind = "image" | "video";

const IMAGE_SET = new Set<string>(IMAGE_MIME_TYPES);
const VIDEO_SET = new Set<string>(VIDEO_MIME_TYPES);

export function classifyMediaMime(mime: string): MediaKind | null {
  const normalized = mime.trim().toLowerCase();
  if (IMAGE_SET.has(normalized)) return "image";
  if (VIDEO_SET.has(normalized)) return "video";
  return null;
}

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** Algunos navegadores envían type vacío; inferimos por extensión. */
export function resolveMediaMime(mime: string, fileName?: string): string {
  const trimmed = mime.trim().toLowerCase();
  if (classifyMediaMime(trimmed)) return trimmed;
  const ext = (fileName ?? "").split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? trimmed;
}

export function isMediaKind(value: unknown): value is MediaKind {
  return value === "image" || value === "video";
}

export function validateMediaFile(input: {
  mime: string;
  size: number;
  name?: string;
}):
  | { ok: true; kind: MediaKind; mime: string }
  | { ok: false; error: string } {
  const mime = resolveMediaMime(input.mime, input.name);
  const kind = classifyMediaMime(mime);
  if (!kind) {
    return {
      ok: false,
      error:
        "El archivo debe ser una imagen (JPG, PNG, WEBP, GIF) o un video (MP4, WEBM, MOV).",
    };
  }
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return { ok: false, error: "El archivo está vacío o no es válido." };
  }
  if (kind === "image" && input.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: "La imagen no puede superar 5 MB." };
  }
  if (kind === "video" && input.size > MAX_VIDEO_BYTES) {
    return { ok: false, error: "El video no puede superar 16 MB." };
  }
  return { ok: true, kind, mime };
}

export function sanitizeFileName(name: string): string {
  const base = name.trim().split(/[/\\]/).pop() ?? "archivo";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "");
  const sliced = cleaned.slice(0, 80);
  return sliced || "archivo";
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildMediaObjectPath(input: {
  organizationId: string;
  businessId: string;
  flowId: string;
  stepId: string;
  fileName: string;
  uniqueId: string;
}): { ok: true; path: string } | { ok: false; error: string } {
  const ids = [
    input.organizationId,
    input.businessId,
    input.flowId,
    input.stepId,
    input.uniqueId,
  ];
  if (ids.some((id) => !UUID_RE.test(id))) {
    return { ok: false, error: "Identificadores de archivo no válidos." };
  }
  const safeName = sanitizeFileName(input.fileName);
  return {
    ok: true,
    path: `${input.organizationId}/${input.businessId}/${input.flowId}/${input.stepId}/${input.uniqueId}-${safeName}`,
  };
}

export function mediaPathBelongsToTenant(
  path: string,
  organizationId: string,
  businessId: string,
): boolean {
  const prefix = `${organizationId}/${businessId}/`;
  return path.startsWith(prefix) && !path.includes("..");
}
