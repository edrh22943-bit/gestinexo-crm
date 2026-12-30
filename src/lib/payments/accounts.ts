/**
 * Datos de pago del negocio para el adelanto.
 * Nunca se inventan números: si faltan, el CRM lo dice y no los envía.
 */

export const PAYMENT_METHODS = ["yape", "bcp", "banco_nacion"] as const;

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number];

export type PaymentAccountDetails = {
  method: PaymentMethodId;
  holderName: string | null;
  accountNumber: string | null;
  cci: string | null;
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodId, string> = {
  yape: "Yape",
  bcp: "BCP",
  banco_nacion: "Banco de la Nación",
};

export function isPaymentMethodId(value: string): value is PaymentMethodId {
  return (PAYMENT_METHODS as readonly string[]).includes(value);
}

export function emptyPaymentAccount(
  method: PaymentMethodId,
): PaymentAccountDetails {
  return {
    method,
    holderName: null,
    accountNumber: null,
    cci: null,
  };
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

export function isPaymentAccountReady(
  account: PaymentAccountDetails | null | undefined,
): boolean {
  if (!account) return false;
  return Boolean(clean(account.holderName) && clean(account.accountNumber));
}

export function paymentAccountFor(
  accounts: PaymentAccountDetails[] | null | undefined,
  method: PaymentMethodId,
): PaymentAccountDetails | null {
  return accounts?.find((row) => row.method === method) ?? null;
}

export function detectPaymentMethod(text: string): PaymentMethodId | null {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return null;

  const hits: Array<{ method: PaymentMethodId; index: number }> = [];
  const yape = normalized.search(/\byape\b/);
  if (yape >= 0) hits.push({ method: "yape", index: yape });
  const bcp = normalized.search(/\bbcp\b/);
  if (bcp >= 0) hits.push({ method: "bcp", index: bcp });
  const nacion = normalized.search(
    /banco de la nacion|banco nacion|\bnacion\b/,
  );
  if (nacion >= 0) hits.push({ method: "banco_nacion", index: nacion });
  if (hits.length === 0) return null;
  hits.sort((a, b) => a.index - b.index);
  return hits[0]!.method;
}

export function formatPaymentAccountReply(input: {
  account: PaymentAccountDetails;
  depositSoles: string;
}): string {
  const label = PAYMENT_METHOD_LABELS[input.account.method];
  const holder = clean(input.account.holderName);
  const number = clean(input.account.accountNumber);
  const cci = clean(input.account.cci);
  const lines = [
    `Datos para el adelanto de S/ ${input.depositSoles} por ${label}:`,
    input.account.method === "yape"
      ? `Nombre: ${holder}`
      : `Titular: ${holder}`,
    input.account.method === "yape" ? `Número: ${number}` : `Cuenta: ${number}`,
  ];
  if (input.account.method !== "yape" && cci) {
    lines.push(`CCI: ${cci}`);
  }
  lines.push("Cuando pagues, mándame el pantallazo por aquí.");
  return lines.join("\n");
}

export function missingPaymentAccountCustomerReply(
  method: PaymentMethodId,
  depositSoles: string,
): string {
  const label = PAYMENT_METHOD_LABELS[method];
  return `Perfecto, ${label} para el adelanto de S/ ${depositSoles}. Te confirmo los datos en un momento.`;
}

export function missingPaymentAccountInternalNote(
  method: PaymentMethodId,
): string {
  const label = PAYMENT_METHOD_LABELS[method];
  return `Chat interno: no hay datos guardados de ${label}. Guárdalos en Datos de pago. El CRM no inventó números.`;
}

export type PaymentAccountFormInput = {
  method: string;
  holderName: string;
  accountNumber: string;
  cci: string;
};

export function parsePaymentAccountForm(
  input: PaymentAccountFormInput,
):
  | { ok: true; value: PaymentAccountDetails }
  | { ok: false; error: string } {
  if (!isPaymentMethodId(input.method)) {
    return { ok: false, error: "Elige Yape, BCP o Banco de la Nación." };
  }
  const holderName = clean(input.holderName);
  const accountNumber = clean(input.accountNumber);
  const cci = input.method === "yape" ? null : clean(input.cci);

  if (!holderName && !accountNumber && !cci) {
    return {
      ok: true,
      value: emptyPaymentAccount(input.method),
    };
  }
  if (!holderName || !accountNumber) {
    const label = PAYMENT_METHOD_LABELS[input.method];
    return {
      ok: false,
      error:
        input.method === "yape"
          ? `Para guardar ${label} necesitas el nombre y el número.`
          : `Para guardar ${label} necesitas el titular y el número de cuenta.`,
    };
  }
  return {
    ok: true,
    value: {
      method: input.method,
      holderName,
      accountNumber,
      cci,
    },
  };
}
