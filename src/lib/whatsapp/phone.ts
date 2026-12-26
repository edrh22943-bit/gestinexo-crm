import { isValidPhoneE164 } from "@/lib/phone";

/** Digits-only WhatsApp id (Meta sends `from` / `wa_id` without +). */
export function whatsappWaIdDigits(waId: string): string {
  return waId.replace(/\D/g, "");
}

/**
 * Converts a WhatsApp wa_id to E.164 when possible.
 * Peru mobiles often arrive as 9 digits starting with 9 — prefix 51.
 */
export function whatsappWaIdToE164(waId: string): string | null {
  const digits = whatsappWaIdDigits(waId);
  if (!digits) return null;

  const candidates: string[] = [];
  if (digits.length === 9 && digits.startsWith("9")) {
    candidates.push(`+51${digits}`);
  }
  candidates.push(`+${digits}`);

  for (const candidate of candidates) {
    if (isValidPhoneE164(candidate)) {
      return candidate;
    }
  }
  return null;
}

/** Cloud API `to` field: digits without +. */
export function e164ToWhatsAppRecipient(phone: string): string {
  return whatsappWaIdDigits(phone);
}
