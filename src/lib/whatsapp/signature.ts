import { createHmac, timingSafeEqual } from "node:crypto";

const SIGNATURE_PREFIX = "sha256=";

export function computeHubSignature256(
  rawBody: string,
  appSecret: string,
): string {
  const digest = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  return `${SIGNATURE_PREFIX}${digest}`;
}

/**
 * Validates Meta `X-Hub-Signature-256` when WHATSAPP_APP_SECRET is configured.
 * If the secret is absent, validation is skipped (returns true).
 */
export function verifyHubSignature256(input: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  appSecret: string | null | undefined;
}): boolean {
  const secret = input.appSecret?.trim();
  if (!secret) {
    return true;
  }

  const header = input.signatureHeader?.trim() ?? "";
  if (!header.startsWith(SIGNATURE_PREFIX)) {
    return false;
  }

  const expected = computeHubSignature256(input.rawBody, secret);
  const received = Buffer.from(header);
  const computed = Buffer.from(expected);
  if (received.length !== computed.length) {
    return false;
  }
  return timingSafeEqual(received, computed);
}
