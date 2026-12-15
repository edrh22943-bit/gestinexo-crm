/**
 * Payload CREATE_SHIPMENT para gestinexo-shalom-worker
 * (scripts/fill-shalom-template.py + test-payload.json).
 */

export const SHALOM_JOB_TYPES = ["CREATE_SHIPMENT", "TRACK_SHIPMENT"] as const;
export type ShalomJobType = (typeof SHALOM_JOB_TYPES)[number];

export const SHALOM_JOB_STATUSES = [
  "PENDING",
  "CLAIMED",
  "SUCCEEDED",
  "FAILED",
] as const;
export type ShalomJobStatus = (typeof SHALOM_JOB_STATUSES)[number];

/** Placeholders claros cuando faltan origen/destino en CRM. */
export const SHALOM_PLACEHOLDER_ORIGIN = "PENDIENTE_ORIGEN";
export const SHALOM_PLACEHOLDER_DESTINATION = "PENDIENTE_DESTINO";
export const SHALOM_PLACEHOLDER_DOCUMENT = "00000000";
export const SHALOM_PLACEHOLDER_PHONE = "999999999";

export type ShalomShipmentPayloadInput = {
  recipientName: string;
  recipientPhoneE164?: string | null;
  recipientDocument?: string | null;
  origin?: string | null;
  destination?: string | null;
  merchandise?: string | null;
  quantity?: number | null;
  insurance?: string | null;
  grr?: string | null;
  /** Si true, el worker intenta confirmar registro. Default false = review seguro. */
  confirm?: boolean;
  leadId?: string | null;
  contactId?: string | null;
};

/**
 * Campos que consume el Excel oficial Shalom Pro + metadatos CRM.
 */
export type ShalomCreateShipmentPayload = {
  recipient_name: string;
  recipient_phone: string;
  recipient_document: string;
  origin: string;
  destination: string;
  merchandise: string;
  quantity: number;
  insurance: string;
  grr: string;
  confirm: boolean;
  mode: string;
  /** Metadatos CRM (el worker los ignora al llenar Excel). */
  crm_lead_id: string | null;
  crm_contact_id: string | null;
  length: number;
  width: number;
  height: number;
  weight_kg: number;
};

function cleanText(value: unknown, fallback: string): string {
  if (value == null) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

/**
 * Shalom espera teléfono local (9 dígitos PE). Desde E.164 +51… toma los últimos 9.
 */
export function phoneForShalom(
  phoneE164: string | null | undefined,
): string {
  if (!phoneE164) return SHALOM_PLACEHOLDER_PHONE;
  const digits = phoneE164.replace(/\D/g, "");
  if (digits.length >= 9) {
    return digits.slice(-9);
  }
  if (digits.length > 0) return digits;
  return SHALOM_PLACEHOLDER_PHONE;
}

export function buildCreateShipmentPayload(
  input: ShalomShipmentPayloadInput,
): ShalomCreateShipmentPayload {
  const name = cleanText(input.recipientName, "SIN_NOMBRE");
  return {
    recipient_name: name,
    recipient_phone: phoneForShalom(input.recipientPhoneE164),
    recipient_document: cleanText(
      input.recipientDocument,
      SHALOM_PLACEHOLDER_DOCUMENT,
    ),
    origin: cleanText(input.origin, SHALOM_PLACEHOLDER_ORIGIN),
    destination: cleanText(input.destination, SHALOM_PLACEHOLDER_DESTINATION),
    merchandise: cleanText(input.merchandise, "PAQUETE XXS"),
    quantity:
      typeof input.quantity === "number" &&
      Number.isFinite(input.quantity) &&
      input.quantity > 0
        ? Math.floor(input.quantity)
        : 1,
    insurance: cleanText(input.insurance, "NO"),
    grr: cleanText(input.grr, "708"),
    confirm: input.confirm === true,
    mode: "CRM_ENQUEUE",
    crm_lead_id: input.leadId ?? null,
    crm_contact_id: input.contactId ?? null,
    length: 0.1,
    width: 0.1,
    height: 0.15,
    weight_kg: 0.25,
  };
}

export type EnqueueEligibility = {
  ok: boolean;
  reason?: string;
};

/**
 * Ideal: payment_status adelanto_ok o etapa «Adelanto OK».
 * Se permite encolar si cualquiera de las dos condiciones se cumple.
 */
export function canEnqueueShalomShipment(params: {
  paymentStatus: string | null | undefined;
  stageName: string | null | undefined;
}): EnqueueEligibility {
  const paymentOk = params.paymentStatus === "adelanto_ok";
  const stageOk =
    typeof params.stageName === "string" &&
    params.stageName.trim().toLowerCase() === "adelanto ok";

  if (paymentOk || stageOk) {
    return { ok: true };
  }

  return {
    ok: false,
    reason:
      "No se puede encolar aún: pon el estado de pago en «Adelanto OK» o mueve la etapa a «Adelanto OK» (basta con uno de los dos).",
  };
}

export function isShalomJobStatus(value: unknown): value is ShalomJobStatus {
  return (
    typeof value === "string" &&
    (SHALOM_JOB_STATUSES as readonly string[]).includes(value)
  );
}

export const SHALOM_JOB_STATUS_LABELS: Record<ShalomJobStatus, string> = {
  PENDING: "En cola",
  CLAIMED: "En proceso (worker)",
  SUCCEEDED: "Completado",
  FAILED: "Fallido",
};

export function formatShalomJobStatus(
  value: string | null | undefined,
): string {
  if (!value) return "—";
  if (isShalomJobStatus(value)) {
    return SHALOM_JOB_STATUS_LABELS[value];
  }
  return value;
}
