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

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errObj =
      payload && typeof payload === "object" && "error" in payload
        ? (payload as { error?: { message?: string } }).error
        : undefined;
    return {
      ok: false,
      status: response.status,
      error: errObj?.message || `Cloud API HTTP ${response.status}`,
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
