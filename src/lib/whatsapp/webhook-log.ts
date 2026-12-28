/**
 * Temporary diagnostic logs for POST /api/webhooks/whatsapp.
 * Never pass tokens, secrets, service-role values, or message bodies.
 */
export const WHATSAPP_WEBHOOK_LOG_PREFIX = "[whatsapp-webhook]";

export function logWhatsAppWebhook(parts: string): void {
  console.info(`${WHATSAPP_WEBHOOK_LOG_PREFIX} ${parts}`);
}

export function formatWhatsAppWebhookId(
  value: string | null | undefined,
): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "null";
}
