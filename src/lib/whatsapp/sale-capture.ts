import { normalizeDocumentNumber } from "@/lib/contacts/document";
import { whatsappWaIdToE164 } from "./phone";
import type { SaleCaptureFacts } from "./sales-reply";

export const DEFAULT_SALE_DEPOSIT_SOLES = 20;
export const SALE_CAPTURE_STAGE_NAME = "Adelanto pendiente";

export function phoneFromSaleFacts(phone: string): string | null {
  const trimmed = phone.trim();
  if (trimmed.startsWith("+")) return trimmed;
  return whatsappWaIdToE164(trimmed);
}

export function documentFromSaleFacts(dni: string): string | null {
  const normalized = normalizeDocumentNumber(dni);
  return normalized.ok ? normalized.document : null;
}

export function saleTitleFromFacts(facts: SaleCaptureFacts): string {
  return `Venta WhatsApp · ${facts.name}`.slice(0, 120);
}

export function tidySaleText(value: string, maxLen = 80): string | null {
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}
