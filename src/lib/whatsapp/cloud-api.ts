import { WHATSAPP_GRAPH_API_VERSION } from "./constants";
import { e164ToWhatsAppRecipient } from "./phone";

export type SendWhatsAppTextInput = {
  to: string;
  body: string;
  accessToken: string;
  phoneNumberId: string;
  fetchImpl?: typeof fetch;
  graphVersion?: string;
};

export type SendWhatsAppTextResult =
  | { ok: true; providerMessageId: string | null }
  | { ok: false; error: string; status?: number };

export function buildWhatsAppTextPayload(to: string, body: string) {
  return {
    messaging_product: "whatsapp" as const,
    recipient_type: "individual" as const,
    to: e164ToWhatsAppRecipient(to),
    type: "text" as const,
    text: { preview_url: false, body },
  };
}

export function whatsappMessagesUrl(
  phoneNumberId: string,
  graphVersion: string = WHATSAPP_GRAPH_API_VERSION,
): string {
  return `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneNumberId)}/messages`;
}

export function whatsappMediaUrl(
  phoneNumberId: string,
  graphVersion: string = WHATSAPP_GRAPH_API_VERSION,
): string {
  return `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneNumberId)}/media`;
}

export function whatsappMediaLookupUrl(
  mediaId: string,
  graphVersion: string = WHATSAPP_GRAPH_API_VERSION,
): string {
  return `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(mediaId)}`;
}

/** WhatsApp Cloud API acepta JPEG/PNG e MP4 para imagen y video. */
export function whatsappSupportedMediaMime(
  kind: "image" | "video",
  mime: string,
): string | null {
  const normalized = mime.trim().toLowerCase();
  if (kind === "image" && (normalized === "image/jpeg" || normalized === "image/png")) {
    return normalized;
  }
  if (kind === "video" && normalized === "video/mp4") {
    return "video/mp4";
  }
  return null;
}

export function buildWhatsAppMediaPayload(input: {
  to: string;
  kind: "image" | "video";
  mediaId: string;
  caption?: string;
}) {
  const caption = input.caption?.trim();
  const media =
    caption && caption.length > 0
      ? { id: input.mediaId, caption }
      : { id: input.mediaId };
  return {
    messaging_product: "whatsapp" as const,
    recipient_type: "individual" as const,
    to: e164ToWhatsAppRecipient(input.to),
    type: input.kind,
    [input.kind]: media,
  };
}

/**
 * Sends a text message through WhatsApp Cloud API.
 * `fetchImpl` is injectable so tests never call Meta.
 */
export async function sendWhatsAppText(
  input: SendWhatsAppTextInput,
): Promise<SendWhatsAppTextResult> {
  const body = input.body.trim();
  if (!body) {
    return { ok: false, error: "El mensaje no puede estar vacío" };
  }
  if (body.length > 4096) {
    return { ok: false, error: "El mensaje supera 4096 caracteres" };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const url = whatsappMessagesUrl(
    input.phoneNumberId,
    input.graphVersion ?? WHATSAPP_GRAPH_API_VERSION,
  );

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildWhatsAppTextPayload(input.to, body)),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de red";
    return { ok: false, error: message };
  }

  return readGraphSendResult(response);
}

async function readGraphJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function graphErrorMessage(payload: unknown, status: number): string {
  const errObj =
    payload && typeof payload === "object" && "error" in payload
      ? (payload as { error?: { message?: string } }).error
      : undefined;
  return errObj?.message || `Cloud API HTTP ${status}`;
}

async function readGraphSendResult(
  response: Response,
): Promise<SendWhatsAppTextResult> {
  const payload = await readGraphJson(response);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: graphErrorMessage(payload, response.status),
    };
  }

  const messages =
    payload &&
    typeof payload === "object" &&
    "messages" in payload &&
    Array.isArray((payload as { messages: unknown }).messages)
      ? (payload as { messages: Array<{ id?: string }> }).messages
      : [];

  return {
    ok: true,
    providerMessageId: messages[0]?.id ?? null,
  };
}

export type UploadWhatsAppMediaInput = {
  bytes: Uint8Array;
  mime: string;
  filename: string;
  accessToken: string;
  phoneNumberId: string;
  fetchImpl?: typeof fetch;
  graphVersion?: string;
};

export async function uploadWhatsAppMedia(
  input: UploadWhatsAppMediaInput,
): Promise<{ ok: true; mediaId: string } | { ok: false; error: string; status?: number }> {
  if (input.bytes.byteLength === 0) {
    return { ok: false, error: "El archivo está vacío" };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const url = whatsappMediaUrl(
    input.phoneNumberId,
    input.graphVersion ?? WHATSAPP_GRAPH_API_VERSION,
  );
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", input.mime);
  form.append(
    "file",
    new Blob([Buffer.from(input.bytes)], { type: input.mime }),
    input.filename,
  );

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
      },
      body: form,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de red";
    return { ok: false, error: message };
  }

  const payload = await readGraphJson(response);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: graphErrorMessage(payload, response.status),
    };
  }

  const mediaId =
    payload &&
    typeof payload === "object" &&
    "id" in payload &&
    typeof (payload as { id: unknown }).id === "string"
      ? (payload as { id: string }).id
      : null;
  if (!mediaId) {
    return { ok: false, error: "Cloud API no devolvió el id del archivo" };
  }
  return { ok: true, mediaId };
}

export type SendWhatsAppMediaInput = {
  to: string;
  kind: "image" | "video";
  bytes: Uint8Array;
  mime: string;
  filename: string;
  caption?: string;
  accessToken: string;
  phoneNumberId: string;
  fetchImpl?: typeof fetch;
  graphVersion?: string;
};

export type DownloadWhatsAppMediaInput = {
  mediaId: string;
  accessToken: string;
  fetchImpl?: typeof fetch;
  graphVersion?: string;
};

export type DownloadWhatsAppMediaResult =
  | { ok: true; bytes: Uint8Array; mime: string }
  | { ok: false; error: string; status?: number };

/**
 * Baja un archivo inbound de WhatsApp (p. ej. el pantallazo del adelanto).
 * `fetchImpl` es inyectable para que los tests no llamen a Meta.
 */
export async function downloadWhatsAppMedia(
  input: DownloadWhatsAppMediaInput,
): Promise<DownloadWhatsAppMediaResult> {
  const mediaId = input.mediaId.trim();
  if (!mediaId) {
    return { ok: false, error: "Falta el id del archivo de WhatsApp" };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const lookupUrl = whatsappMediaLookupUrl(
    mediaId,
    input.graphVersion ?? WHATSAPP_GRAPH_API_VERSION,
  );

  let lookupResponse: Response;
  try {
    lookupResponse = await fetchImpl(lookupUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${input.accessToken}` },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de red";
    return { ok: false, error: message };
  }

  const lookupPayload = await readGraphJson(lookupResponse);
  if (!lookupResponse.ok) {
    return {
      ok: false,
      status: lookupResponse.status,
      error: graphErrorMessage(lookupPayload, lookupResponse.status),
    };
  }

  const mediaUrl =
    lookupPayload &&
    typeof lookupPayload === "object" &&
    "url" in lookupPayload &&
    typeof (lookupPayload as { url: unknown }).url === "string"
      ? (lookupPayload as { url: string }).url
      : null;
  const mimeFromLookup =
    lookupPayload &&
    typeof lookupPayload === "object" &&
    "mime_type" in lookupPayload &&
    typeof (lookupPayload as { mime_type: unknown }).mime_type === "string"
      ? (lookupPayload as { mime_type: string }).mime_type
      : null;

  if (!mediaUrl) {
    return { ok: false, error: "Cloud API no devolvió la URL del archivo" };
  }

  let fileResponse: Response;
  try {
    fileResponse = await fetchImpl(mediaUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${input.accessToken}` },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de red";
    return { ok: false, error: message };
  }

  if (!fileResponse.ok) {
    return {
      ok: false,
      status: fileResponse.status,
      error: `Cloud API HTTP ${fileResponse.status}`,
    };
  }

  const bytes = new Uint8Array(await fileResponse.arrayBuffer());
  if (bytes.byteLength === 0) {
    return { ok: false, error: "El archivo de WhatsApp está vacío" };
  }

  const mimeHeader = fileResponse.headers.get("content-type");
  return {
    ok: true,
    bytes,
    mime: mimeFromLookup || mimeHeader || "image/jpeg",
  };
}

/**
 * Sube el archivo a Meta y lo envía como imagen o video.
 */
export async function sendWhatsAppMedia(
  input: SendWhatsAppMediaInput,
): Promise<SendWhatsAppTextResult> {
  const mime = whatsappSupportedMediaMime(input.kind, input.mime);
  if (!mime) {
    return {
      ok: false,
      error:
        input.kind === "image"
          ? "WhatsApp solo envía imágenes JPG o PNG"
          : "WhatsApp solo envía videos MP4",
    };
  }

  const uploaded = await uploadWhatsAppMedia({
    bytes: input.bytes,
    mime,
    filename: input.filename,
    accessToken: input.accessToken,
    phoneNumberId: input.phoneNumberId,
    fetchImpl: input.fetchImpl,
    graphVersion: input.graphVersion,
  });
  if (!uploaded.ok) return uploaded;

  const fetchImpl = input.fetchImpl ?? fetch;
  const url = whatsappMessagesUrl(
    input.phoneNumberId,
    input.graphVersion ?? WHATSAPP_GRAPH_API_VERSION,
  );

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        buildWhatsAppMediaPayload({
          to: input.to,
          kind: input.kind,
          mediaId: uploaded.mediaId,
          caption: input.caption,
        }),
      ),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de red";
    return { ok: false, error: message };
  }

  return readGraphSendResult(response);
}
