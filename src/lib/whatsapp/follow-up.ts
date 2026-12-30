export const FOLLOWUP_REMINDER_TYPE = "followup_reminder";
export const FOLLOWUP_OFFER_TYPE = "followup_offer";

export const DEFAULT_FOLLOWUP_WAIT_MS = 10 * 60 * 1000;

export type FollowUpMessage = {
  direction: "inbound" | "outbound";
  messageType: string;
  status: string;
  createdAt: string;
};

export type FollowUpKind = "reminder" | "offer";

export function followUpWaitMs(
  envValue: string | undefined = process.env.WHATSAPP_FOLLOWUP_MINUTES,
): number {
  const minutes = Number(envValue);
  if (Number.isFinite(minutes) && minutes > 0) {
    return minutes * 60 * 1000;
  }
  return DEFAULT_FOLLOWUP_WAIT_MS;
}

function timeMs(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Si el cliente no contesta: a los 10 min un recordatorio;
 * 10 min después del recordatorio, reenviar la oferta.
 */
export function decideFollowUp(input: {
  messages: FollowUpMessage[];
  now: Date;
  waitMs?: number;
  startedAt?: Date;
}): FollowUpKind | null {
  const waitMs = input.waitMs ?? DEFAULT_FOLLOWUP_WAIT_MS;
  const ordered = [...input.messages].sort(
    (a, b) => timeMs(a.createdAt) - timeMs(b.createdAt),
  );
  if (ordered.length === 0) return null;

  let lastInboundIndex = -1;
  for (let i = ordered.length - 1; i >= 0; i -= 1) {
    if (ordered[i]?.direction === "inbound") {
      lastInboundIndex = i;
      break;
    }
  }
  if (lastInboundIndex < 0) return null;

  const afterInbound = ordered.slice(lastInboundIndex + 1);
  if (afterInbound.some((row) => row.direction === "inbound")) return null;

  const successfulOutbound = afterInbound.filter(
    (row) =>
      row.direction === "outbound" &&
      (row.status === "sent" ||
        row.status === "delivered" ||
        row.status === "read"),
  );
  if (successfulOutbound.length === 0) return null;

  const lastSuccessful = successfulOutbound[successfulOutbound.length - 1]!;
  const nowMs = input.now.getTime();
  const dueAt = timeMs(lastSuccessful.createdAt) + waitMs;
  if (nowMs < dueAt) return null;
  // Un seguimiento que venció con el CRM apagado no se dispara al arrancar.
  if (input.startedAt && dueAt < input.startedAt.getTime()) return null;

  const sentReminder = successfulOutbound.some(
    (row) => row.messageType === FOLLOWUP_REMINDER_TYPE,
  );
  const sentOffer = successfulOutbound.some(
    (row) => row.messageType === FOLLOWUP_OFFER_TYPE,
  );
  if (sentOffer) return null;
  if (sentReminder) return "offer";
  return "reminder";
}
