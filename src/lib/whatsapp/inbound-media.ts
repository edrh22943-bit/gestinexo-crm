/** Descarga y ruta del pantallazo inbound de WhatsApp. */

export const WHATSAPP_INBOUND_MEDIA_BUCKET = "whatsapp-inbound-media";

export const INBOUND_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_INBOUND_IMAGE_BYTES = 5 * 1024 * 1024;

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function normalizeInboundImageMime(mime: string | null | undefined): string | null {
  const normalized = (mime ?? "").trim().toLowerCase().split(";")[0]?.trim() ?? "";
  if (normalized === "image/jpg") return "image/jpeg";
  if ((INBOUND_IMAGE_MIME_TYPES as readonly string[]).includes(normalized)) {
    return normalized;
  }
  return null;
}

export function inboundMediaExtension(mime: string): string {
  return MIME_EXT[mime] ?? "jpg";
}

export function inboundMediaPathBelongsToTenant(
  path: string,
  organizationId: string,
  businessId: string,
): boolean {
  const prefix = `${organizationId}/${businessId}/`;
  return path.startsWith(prefix) && !path.includes("..");
}

export function buildInboundMediaPath(input: {
  organizationId: string;
  businessId: string;
  conversationId: string;
  providerMessageId: string;
  mime: string;
}): string {
  const safeId = input.providerMessageId.replace(/[^A-Za-z0-9._-]/g, "_");
  return `${input.organizationId}/${input.businessId}/whatsapp/${input.conversationId}/${safeId}.${inboundMediaExtension(input.mime)}`;
}

export function leadHasPaymentProof(input: {
  paymentProofPath?: string | null;
  paymentProofUrl?: string | null;
}): boolean {
  return Boolean(input.paymentProofPath?.trim() || input.paymentProofUrl?.trim());
}
