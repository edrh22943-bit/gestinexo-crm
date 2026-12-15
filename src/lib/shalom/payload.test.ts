import { describe, expect, it } from "vitest";
import {
  SHALOM_PLACEHOLDER_DESTINATION,
  SHALOM_PLACEHOLDER_DOCUMENT,
  SHALOM_PLACEHOLDER_ORIGIN,
  SHALOM_PLACEHOLDER_PHONE,
  buildCreateShipmentPayload,
  canEnqueueShalomShipment,
  formatShalomJobStatus,
  phoneForShalom,
} from "./payload";

describe("phoneForShalom", () => {
  it("toma últimos 9 dígitos de E.164 PE", () => {
    expect(phoneForShalom("+51987654321")).toBe("987654321");
  });

  it("usa placeholder si falta teléfono", () => {
    expect(phoneForShalom(null)).toBe(SHALOM_PLACEHOLDER_PHONE);
    expect(phoneForShalom("")).toBe(SHALOM_PLACEHOLDER_PHONE);
  });
});

describe("buildCreateShipmentPayload", () => {
  it("arma payload compatible con test-payload / fill-shalom-template", () => {
    const payload = buildCreateShipmentPayload({
      recipientName: "Ana Pérez",
      recipientPhoneE164: "+51911112222",
      origin: "POCOLLAY",
      destination: "CAMANA",
      leadId: "lead-1",
      contactId: "contact-1",
    });

    expect(payload.recipient_name).toBe("Ana Pérez");
    expect(payload.recipient_phone).toBe("911112222");
    expect(payload.origin).toBe("POCOLLAY");
    expect(payload.destination).toBe("CAMANA");
    expect(payload.merchandise).toBe("PAQUETE XXS");
    expect(payload.quantity).toBe(1);
    expect(payload.insurance).toBe("NO");
    expect(payload.grr).toBe("708");
    expect(payload.confirm).toBe(false);
    expect(payload.mode).toBe("CRM_ENQUEUE");
    expect(payload.crm_lead_id).toBe("lead-1");
    expect(payload.crm_contact_id).toBe("contact-1");
    expect(payload.recipient_document).toBe(SHALOM_PLACEHOLDER_DOCUMENT);
  });

  it("usa placeholders claros si faltan origen/destino", () => {
    const payload = buildCreateShipmentPayload({
      recipientName: "Cliente",
    });
    expect(payload.origin).toBe(SHALOM_PLACEHOLDER_ORIGIN);
    expect(payload.destination).toBe(SHALOM_PLACEHOLDER_DESTINATION);
    expect(payload.recipient_phone).toBe(SHALOM_PLACEHOLDER_PHONE);
  });

  it("pasa recipient_document cuando se provee (sin caer a 00000000)", () => {
    const payload = buildCreateShipmentPayload({
      recipientName: "Ana",
      recipientDocument: "87654321",
    });
    expect(payload.recipient_document).toBe("87654321");
  });
});

describe("canEnqueueShalomShipment", () => {
  it("permite con payment_status adelanto_ok", () => {
    expect(
      canEnqueueShalomShipment({
        paymentStatus: "adelanto_ok",
        stageName: "Lead",
      }).ok,
    ).toBe(true);
  });

  it("permite con etapa Adelanto OK", () => {
    expect(
      canEnqueueShalomShipment({
        paymentStatus: "pendiente_adelanto",
        stageName: "Adelanto OK",
      }).ok,
    ).toBe(true);
  });

  it("bloquea si ni pago ni etapa están OK", () => {
    const result = canEnqueueShalomShipment({
      paymentStatus: "pendiente_adelanto",
      stageName: "Lead",
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/No se puede encolar/i);
    expect(result.reason).toMatch(/Adelanto OK/i);
  });
});

describe("formatShalomJobStatus", () => {
  it("traduce estados conocidos", () => {
    expect(formatShalomJobStatus("PENDING")).toBe("En cola");
    expect(formatShalomJobStatus("CLAIMED")).toBe("En proceso (worker)");
    expect(formatShalomJobStatus("SUCCEEDED")).toBe("Completado");
    expect(formatShalomJobStatus("FAILED")).toBe("Fallido");
  });
});
