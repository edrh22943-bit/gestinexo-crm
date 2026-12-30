import { describe, expect, it } from "vitest";
import {
  buildFollowUpOffer,
  buildFollowUpReminder,
  decideSalesReply,
  flowKnowledgeFromTexts,
} from "./sales-reply";

const emptyContact = {
  name: "María Lentes",
  documentNumber: null,
  phoneE164: "+51987654321",
};

describe("decideSalesReply", () => {
  it("saluda y ofrece lentes sin usar un paso fijo de flujo", () => {
    const decision = decideSalesReply({
      inboundText: "Hola, quiero lentes",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: flowKnowledgeFromTexts([
        "Paso 1: pide el adelanto",
        "Paso 2: pide el pantallazo",
      ]),
    });
    expect(decision.body).toMatch(/^Hola\./);
    expect(decision.body).not.toMatch(/María Lentes/);
    expect(decision.body).toMatch(/lentes/i);
    expect(decision.body).toMatch(/ciudad/i);
    expect(decision.body).not.toBe("Paso 1: pide el adelanto");
  });

  it("saluda con Hola aunque el contacto tenga nombre", () => {
    const decision = decideSalesReply({
      inboundText: "Hola",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: null,
    });
    expect(decision.body).toMatch(/^Hola\./);
    expect(decision.body).not.toMatch(/Hola María/);
    expect(decision.body).not.toMatch(/María Lentes/);
  });

  it("responde el precio si el cliente lo pregunta, aunque el flujo tenga otros pasos", () => {
    const decision = decideSalesReply({
      inboundText: "¿Cuánto cuestan?",
      inboundType: "text",
      history: [
        {
          direction: "outbound",
          messageType: "text",
          bodyText: "Hola. ¿A qué ciudad te los mando?",
        },
      ],
      contact: emptyContact,
      lead: {
        amount: 89,
        depositAmount: 20,
        paymentStatus: "pendiente_adelanto",
        shalomGuide: null,
        shalomKey: null,
        shalomTracking: null,
        stageName: "Lead",
      },
      flow: flowKnowledgeFromTexts(["Paso 2: pide el pantallazo"]),
    });
    expect(decision.body).toMatch(/S\/ 89/);
    expect(decision.body).not.toMatch(/pantallazo/i);
  });

  it("habla de envío a destino cuando el cliente da la ciudad", () => {
    const decision = decideSalesReply({
      inboundText: "Arequipa",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: null,
    });
    expect(decision.body).toMatch(/Arequipa/);
    expect(decision.body).toMatch(/destino/i);
  });

  it("no toma Credialtoque como ciudad en el texto de preguntas frecuentes", () => {
    const decision = decideSalesReply({
      inboundText:
        "Tienes 184 preguntas frecuentes guardadas para Credialtoque.",
      inboundType: "text",
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "agencia Shalom Cercado",
        },
      ],
      contact: {
        name: "María Lentes",
        documentNumber: "45678912",
        phoneE164: "+51987654321",
      },
      lead: null,
      flow: null,
    });
    expect(decision.body).not.toMatch(/envío a Credialtoque/i);
    expect(decision.body).not.toMatch(/Seguimos con el envío a Credialtoque/);
    expect(decision.body).toMatch(/A qué ciudad te lo enviamos/i);
  });

  it("acepta Arequipa como ciudad cuando el mensaje la nombra", () => {
    const decision = decideSalesReply({
      inboundText: "envio a Arequipa",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: null,
    });
    expect(decision.body).toMatch(/Arequipa/);
  });

  it("pide los datos que faltan y no inventa un paso rígido", () => {
    const decision = decideSalesReply({
      inboundText: "Mi DNI es 45678912",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: null,
    });
    expect(decision.body).toMatch(/agencia Shalom/i);
    expect(decision.body).not.toMatch(/pantallazo/i);
  });

  it("trata un pantallazo como comprobante, no como el siguiente texto del flujo", () => {
    const decision = decideSalesReply({
      inboundText: "[Imagen]",
      inboundType: "image",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: flowKnowledgeFromTexts(["Cuando pagues, envía el pantallazo."]),
    });
    expect(decision.body).toMatch(/Recibí el pantallazo/i);
  });

  it("si el cliente dice que va a pagar, habla del adelanto y no del siguiente paso", () => {
    const decision = decideSalesReply({
      inboundText: "Ok, te pago",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: flowKnowledgeFromTexts(["Cuando pagues, envía el pantallazo."]),
    });
    expect(decision.body).toMatch(/adelanto/i);
    expect(decision.body).toMatch(/Yape/i);
  });

  it("marca envío de media si piden fotos de confianza", () => {
    const decision = decideSalesReply({
      inboundText: "¿Me mandas fotos? ¿Son reales?",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: null,
    });
    expect(decision.sendTrustMedia).toBe(true);
  });
});

describe("follow-up copy", () => {
  it("arma un recordatorio corto", () => {
    expect(buildFollowUpReminder()).toMatch(/Sigues ahí/i);
  });

  it("repite la oferta con el precio conocido", () => {
    const body = buildFollowUpOffer({
      flow: flowKnowledgeFromTexts(["Lentes clásicos S/ 79 con envío Shalom"]),
      lead: null,
    });
    expect(body).toMatch(/S\/79|S\/ 79/);
  });
});
