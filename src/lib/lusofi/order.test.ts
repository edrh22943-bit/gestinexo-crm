import { describe, expect, it, vi } from "vitest";
import {
  buildLusofiOrder,
  paymentMethodFromChat,
  splitSaleName,
} from "./order";
import { registerSaleInLusofi } from "./register";

const facts = {
  name: "Ana Maria Perez Lopez",
  dni: "45678912",
  phone: "+51987654321",
  city: "Arequipa",
  agency: "AV PARRA 379",
};

describe("armado del pedido LUSOFI", () => {
  it("parte el nombre en paterno y materno", () => {
    expect(splitSaleName("Ana Maria Perez Lopez")).toEqual({
      nombre: "Ana Maria",
      paterno: "Perez",
      materno: "Lopez",
    });
    expect(splitSaleName("Ana Perez")).toBeNull();
  });

  it("arma el pedido pendiente sin crear una venta", () => {
    const payload = buildLusofiOrder({
      clientSaleId: "lead-prueba",
      facts,
      paymentMethod: "yape",
      productId: "product-fixture",
      now: new Date("2026-12-30T17:00:00.000Z"),
    });
    expect(payload).toMatchObject({
      client_sale_id: "lead-prueba",
      name: "Ana Maria Perez Lopez",
      phone: "987654321",
      document_type: "DNI",
      address: "Arequipa",
      city: "Arequipa",
      origin_city: "POCOLLAY",
      agency: "AV PARRA 379",
      payment_method: "YAPE",
      shipping_mode: "TERRESTRE",
      items: [{ kind: "PRODUCT", id: "product-fixture", quantity: 1 }],
      sale_date: "2026-12-30",
    });
    expect(payload?.document_number).toBe("45678912");
  });

  it("usa el medio de pago que eligió el cliente", () => {
    expect(
      paymentMethodFromChat({
        inboundText: "BCP",
        history: [],
      }),
    ).toBe("bcp");
    expect(
      buildLusofiOrder({
        clientSaleId: "lead-prueba",
        facts,
        paymentMethod: "banco_nacion",
        productId: "product-fixture",
      })?.payment_method,
    ).toBe("BANCO_NACION");
  });

  it("no llama al alta de LUSOFI si falta la sesión ADMIN", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).endsWith("/api/catalog")) {
        return new Response(
          JSON.stringify({
            products: [{ id: "product-fixture", sku: "ED-6EN1" }],
          }),
          { status: 200 },
        );
      }
      throw new Error("no debe registrar una venta real");
    });
    const previous = process.env.LUSOFI_ADMIN_ACCESS_TOKEN;
    delete process.env.LUSOFI_ADMIN_ACCESS_TOKEN;
    const result = await registerSaleInLusofi({
      clientSaleId: "lead-prueba",
      facts,
      inboundText: "Yape",
      history: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    if (previous) process.env.LUSOFI_ADMIN_ACCESS_TOKEN = previous;
    expect(result).toEqual({ ok: false, reason: "missing_admin_session" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("/api/catalog");
  });
});
