import { coerceLeadAmount, parseAmount } from "@/lib/leads/amount";

/** Allowed `leads.payment_status` values (DB check constraint). */
export const PAYMENT_STATUSES = [
  "pendiente_adelanto",
  "adelanto_ok",
  "saldo_pendiente",
  "pagado",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pendiente_adelanto: "Pendiente adelanto",
  adelanto_ok: "Adelanto OK",
  saldo_pendiente: "Saldo pendiente",
  pagado: "Pagado",
};

export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return (
    typeof value === "string" &&
    (PAYMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function parsePaymentStatus(
  value: unknown,
): { ok: true; status: PaymentStatus | null } | { ok: false; error: string } {
  if (value === null || value === undefined) {
    return { ok: true, status: null };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "Estado de pago no válido" };
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return { ok: true, status: null };
  }
  if (!isPaymentStatus(trimmed)) {
    return { ok: false, error: "Estado de pago no válido" };
  }
  return { ok: true, status: trimmed };
}

export function formatPaymentStatus(
  value: string | null | undefined,
): string {
  if (!value) return "—";
  if (isPaymentStatus(value)) {
    return PAYMENT_STATUS_LABELS[value];
  }
  return value;
}

/** Si llegó el pantallazo, el CRM sigue en revisión: no marca Adelanto OK. */
export function formatLeadPaymentReview(
  status: string | null | undefined,
  hasProof: boolean,
): string {
  if (hasProof && (status === "pendiente_adelanto" || !status)) {
    return "Pantallazo en revisión";
  }
  return formatPaymentStatus(status);
}

export function leadProofPresent(lead: {
  payment_proof_path?: string | null;
  payment_proof_url?: string | null;
}): boolean {
  return Boolean(
    lead.payment_proof_path?.trim() || lead.payment_proof_url?.trim(),
  );
}

/**
 * Saldo pendiente = total − adelanto (null si no hay total).
 */
export function computeBalanceDue(
  amount: number | string | null | undefined,
  depositAmount: number | string | null | undefined,
): number | null {
  const total = coerceLeadAmount(amount);
  if (total == null) return null;
  const deposit = coerceLeadAmount(depositAmount) ?? 0;
  return Math.round((total - deposit) * 100) / 100;
}

export function parsePaymentProofUrl(
  value: unknown,
): { ok: true; url: string | null } | { ok: false; error: string } {
  if (value === null || value === undefined) {
    return { ok: true, url: null };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "La URL del pantallazo no es válida" };
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return { ok: true, url: null };
  }
  if (trimmed.length > 2000) {
    return { ok: false, error: "La URL del pantallazo es demasiado larga" };
  }
  return { ok: true, url: trimmed };
}

export function parseOptionalText(
  value: unknown,
  label: string,
  maxLen = 200,
): { ok: true; text: string | null } | { ok: false; error: string } {
  if (value === null || value === undefined) {
    return { ok: true, text: null };
  }
  if (typeof value !== "string") {
    return { ok: false, error: `${label} no válido` };
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return { ok: true, text: null };
  }
  if (trimmed.length > maxLen) {
    return { ok: false, error: `${label} es demasiado largo` };
  }
  return { ok: true, text: trimmed };
}

/** Re-export parseAmount for deposit_amount (same rules as amount). */
export function parseDepositAmount(value: unknown) {
  const result = parseAmount(value);
  if (!result.ok) {
    return { ok: false as const, error: "El adelanto debe ser un número ≥ 0" };
  }
  return result;
}
