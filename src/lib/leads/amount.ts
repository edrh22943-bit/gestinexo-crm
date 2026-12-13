/**
 * Lead amounts are decimal currency units (not integer cents), matching
 * `leads.amount numeric(14, 2)`. PostgREST often returns numerics as strings.
 */

export type AmountParseResult =
  | { ok: true; amount: number | null }
  | { ok: false; error: string };

/**
 * Parses form / API amount input into a decimal number or null (empty).
 * Accepts number, string with `.` or `,` decimals, and trims whitespace.
 */
export function parseAmount(value: unknown): AmountParseResult {
  if (value === null || value === undefined) {
    return { ok: true, amount: null };
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) {
      return { ok: false, error: "El monto debe ser un número ≥ 0" };
    }
    return { ok: true, amount: roundMoney(value) };
  }

  if (typeof value !== "string") {
    return { ok: false, error: "El monto debe ser un número ≥ 0" };
  }

  const trimmed = value.trim();
  if (trimmed === "") {
    return { ok: true, amount: null };
  }

  const normalized = normalizeDecimalString(trimmed);
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, error: "El monto debe ser un número ≥ 0" };
  }

  return { ok: true, amount: roundMoney(n) };
}

/**
 * Coerces a DB / list value (number or numeric string) to number | null.
 */
export function coerceLeadAmount(
  value: number | string | null | undefined,
): number | null {
  const parsed = parseAmount(value);
  return parsed.ok ? parsed.amount : null;
}

/**
 * Formats an amount for the leads list. Empty / invalid → "—".
 */
export function formatLeadAmount(
  value: number | string | null | undefined,
): string {
  const amount = coerceLeadAmount(value);
  if (amount === null) {
    return "—";
  }
  return amount.toLocaleString("es-PE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

/**
 * Formats a pipeline / dashboard total in PEN. Null → "S/ 0".
 */
export function formatMoneyPEN(
  value: number | string | null | undefined,
): string {
  const amount = coerceLeadAmount(value) ?? 0;
  return amount.toLocaleString("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "1.234,56" | "1234,56" | "1234.56" → parseable JS number string */
function normalizeDecimalString(raw: string): string {
  const cleaned = raw.replace(/\s/g, "");
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    // Assume `.` thousands and `,` decimal (es-PE): 1.234,56
    return cleaned.replace(/\./g, "").replace(",", ".");
  }
  if (hasComma) {
    return cleaned.replace(",", ".");
  }
  return cleaned;
}
