import {
  buildLusofiOrder,
  LUSOFI_PRODUCT_SKU,
  paymentMethodFromChat,
  type LusofiOrderPayload,
} from "./order";
import type { SaleCaptureFacts, SalesTurn } from "@/lib/whatsapp/sales-reply";

export type LusofiRegisterResult =
  | { ok: true; status: string | null; idempotent: boolean }
  | {
      ok: false;
      reason:
        | "incomplete"
        | "missing_admin_session"
        | "product_not_found"
        | "rejected"
        | "unreachable";
    };

type FetchLike = typeof fetch;

function readEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

export function lusofiBaseUrl(): string {
  return (readEnv("LUSOFI_BASE_URL") ?? "http://127.0.0.1:3456").replace(
    /\/+$/,
    "",
  );
}

export function lusofiAdminTokenConfigured(): boolean {
  return Boolean(readEnv("LUSOFI_ADMIN_ACCESS_TOKEN"));
}

async function findProductId(
  fetchImpl: FetchLike,
  baseUrl: string,
): Promise<string | null> {
  const configured = readEnv("LUSOFI_PRODUCT_ID");
  if (configured) return configured;
  const response = await fetchImpl(`${baseUrl}/api/catalog`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    products?: Array<{ id?: string; sku?: string }>;
  };
  const sku = readEnv("LUSOFI_PRODUCT_SKU") ?? LUSOFI_PRODUCT_SKU;
  const product = (body.products ?? []).find((row) => row.sku === sku);
  return product?.id?.trim() || null;
}

export async function registerSaleInLusofi(input: {
  clientSaleId: string;
  facts: SaleCaptureFacts;
  inboundText: string | null;
  history: SalesTurn[];
  now?: Date;
  fetchImpl?: FetchLike;
}): Promise<LusofiRegisterResult> {
  const paymentMethod = paymentMethodFromChat({
    inboundText: input.inboundText,
    history: input.history,
  });
  if (!paymentMethod) return { ok: false, reason: "incomplete" };
  if (process.env.VITEST && !input.fetchImpl) {
    return { ok: false, reason: "missing_admin_session" };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const baseUrl = lusofiBaseUrl();
  let productId: string | null = null;
  try {
    productId = await findProductId(fetchImpl, baseUrl);
  } catch {
    return { ok: false, reason: "unreachable" };
  }
  if (!productId) return { ok: false, reason: "product_not_found" };

  const payload = buildLusofiOrder({
    clientSaleId: input.clientSaleId,
    facts: input.facts,
    paymentMethod,
    productId,
    now: input.now,
  });
  if (!payload) return { ok: false, reason: "incomplete" };

  const token = readEnv("LUSOFI_ADMIN_ACCESS_TOKEN");
  if (!token) return { ok: false, reason: "missing_admin_session" };

  return postLusofiOrder({ payload, token, baseUrl, fetchImpl });
}

export async function postLusofiOrder(input: {
  payload: LusofiOrderPayload;
  token: string;
  baseUrl: string;
  fetchImpl?: FetchLike;
}): Promise<LusofiRegisterResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(`${input.baseUrl}/api/admin/orders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input.payload),
    });
    const body = (await response.json().catch(() => null)) as {
      order?: { status?: string };
      idempotent?: boolean;
    } | null;
    if (!response.ok) return { ok: false, reason: "rejected" };
    return {
      ok: true,
      status: body?.order?.status ?? null,
      idempotent: Boolean(body?.idempotent),
    };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

export function lusofiInternalNote(result: LusofiRegisterResult): string | null {
  if (result.ok) {
    return result.status === "PENDING_PAYMENT"
      ? "Venta registrada en LUSOFI. Queda pendiente de pago."
      : "Venta registrada en LUSOFI.";
  }
  if (result.reason === "incomplete") return null;
  if (result.reason === "missing_admin_session") {
    return "No se registró la venta en LUSOFI: falta la sesión ADMIN.";
  }
  if (result.reason === "product_not_found") {
    return "No se registró la venta en LUSOFI: no encontré el producto ED-6EN1.";
  }
  if (result.reason === "rejected") {
    return "LUSOFI rechazó el registro de la venta. El pedido no se creó.";
  }
  return "No se pudo conectar con LUSOFI para registrar la venta.";
}
