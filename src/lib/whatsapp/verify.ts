export type WhatsAppVerifyQuery = {
  mode: string | null;
  token: string | null;
  challenge: string | null;
};

export function readWhatsAppVerifyQuery(
  searchParams: URLSearchParams,
): WhatsAppVerifyQuery {
  return {
    mode: searchParams.get("hub.mode"),
    token: searchParams.get("hub.verify_token"),
    challenge: searchParams.get("hub.challenge"),
  };
}

export type WhatsAppVerifyResult =
  | { ok: true; challenge: string }
  | { ok: false; status: 403 | 503; error: string };

export function verifyWhatsAppWebhookGet(input: {
  query: WhatsAppVerifyQuery;
  verifyToken: string | null;
}): WhatsAppVerifyResult {
  if (!input.verifyToken) {
    return {
      ok: false,
      status: 503,
      error: "WHATSAPP_VERIFY_TOKEN is not configured",
    };
  }

  if (input.query.mode !== "subscribe") {
    return { ok: false, status: 403, error: "Invalid hub.mode" };
  }

  if (!input.query.token || input.query.token !== input.verifyToken) {
    return { ok: false, status: 403, error: "Invalid verify token" };
  }

  if (!input.query.challenge) {
    return { ok: false, status: 403, error: "Missing hub.challenge" };
  }

  return { ok: true, challenge: input.query.challenge };
}
