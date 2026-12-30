import type { PaymentMethodId } from "@/lib/payments/accounts";
import { detectPaymentMethod } from "@/lib/payments/accounts";
import { documentFromSaleFacts, phoneFromSaleFacts } from "@/lib/whatsapp/sale-capture";
import type { SaleCaptureFacts, SalesTurn } from "@/lib/whatsapp/sales-reply";

export const LUSOFI_ORIGIN = "POCOLLAY";
export const LUSOFI_PRODUCT_SKU = "ED-6EN1";
export const LUSOFI_PRODUCT_NAME = "Lentes 6 en 1";

export type LusofiPaymentMethod = "YAPE" | "BCP" | "BANCO_NACION";

export type LusofiOrderPayload = {
  client_sale_id: string;
  name: string;
  phone: string;
  document_type: "DNI";
  document_number: string;
  address: string;
  city: string;
  origin_city: typeof LUSOFI_ORIGIN;
  agency: string;
  payment_method: LusofiPaymentMethod;
  shipping_mode: "TERRESTRE";
  items: Array<{ kind: "PRODUCT"; id: string; quantity: 1 }>;
  sale_date: string;
};

const PAYMENT_TO_LUSOFI: Record<PaymentMethodId, LusofiPaymentMethod> = {
  yape: "YAPE",
  bcp: "BCP",
  banco_nacion: "BANCO_NACION",
};

/** Penúltimo apellido paterno, último materno. El resto es el nombre. */
export function splitSaleName(fullName: string): {
  nombre: string;
  paterno: string;
  materno: string;
} | null {
  const parts = fullName.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (parts.length < 3) return null;
  const nombre = parts.slice(0, -2).join(" ");
  const paterno = parts[parts.length - 2] ?? "";
  const materno = parts[parts.length - 1] ?? "";
  if (nombre.length < 2 || paterno.length < 2 || materno.length < 2) return null;
  return { nombre, paterno, materno };
}

export function lusofiPaymentMethod(
  method: PaymentMethodId,
): LusofiPaymentMethod {
  return PAYMENT_TO_LUSOFI[method];
}

export function paymentMethodFromChat(input: {
  inboundText: string | null;
  history: SalesTurn[];
}): PaymentMethodId | null {
  const texts = [
    ...input.history
      .filter((turn) => turn.direction === "inbound")
      .map((turn) => turn.bodyText ?? ""),
    input.inboundText ?? "",
  ];
  for (let i = texts.length - 1; i >= 0; i -= 1) {
    const method = detectPaymentMethod(texts[i] ?? "");
    if (method) return method;
  }
  return null;
}

export function limaSaleDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function localPhone(phone: string): string | null {
  const e164 = phoneFromSaleFacts(phone);
  if (!e164) return null;
  const digits = e164.replace(/\D/g, "");
  if (digits.length < 9) return null;
  return digits.slice(-9);
}

export function buildLusofiOrder(input: {
  clientSaleId: string;
  facts: SaleCaptureFacts;
  paymentMethod: PaymentMethodId;
  productId: string;
  now?: Date;
}): LusofiOrderPayload | null {
  const split = splitSaleName(input.facts.name);
  const documentNumber = documentFromSaleFacts(input.facts.dni);
  const phone = localPhone(input.facts.phone);
  const city = input.facts.city.replace(/\s+/g, " ").trim();
  const agency = input.facts.agency.replace(/\s+/g, " ").trim();
  const productId = input.productId.trim();
  const clientSaleId = input.clientSaleId.trim();
  if (
    !split ||
    !documentNumber ||
    !phone ||
    city.length < 2 ||
    agency.length < 2 ||
    !productId ||
    clientSaleId.length < 1
  ) {
    return null;
  }

  return {
    client_sale_id: clientSaleId.slice(0, 120),
    name: [split.nombre, split.paterno, split.materno].join(" "),
    phone,
    document_type: "DNI",
    document_number: documentNumber,
    address: city,
    city,
    origin_city: LUSOFI_ORIGIN,
    agency,
    payment_method: lusofiPaymentMethod(input.paymentMethod),
    shipping_mode: "TERRESTRE",
    items: [{ kind: "PRODUCT", id: productId, quantity: 1 }],
    sale_date: limaSaleDate(input.now),
  };
}
