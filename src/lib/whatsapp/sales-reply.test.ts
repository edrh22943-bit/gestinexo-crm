import { describe, expect, it } from "vitest";
import type { PaymentAccountDetails } from "@/lib/payments/accounts";
import {
  buildFollowUpOffer,
  buildFollowUpReminder,
  collectSaleCaptureFacts,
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

  it("habla de envío gratis cuando el cliente da la ciudad", () => {
    const decision = decideSalesReply({
      inboundText: "Arequipa",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: null,
    });
    expect(decision.body).toMatch(/Arequipa/);
    expect(decision.body).toMatch(/gratis/i);
    expect(decision.body).not.toMatch(/destino/i);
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
    expect(decision.body).toMatch(/nombre completo/i);
    expect(decision.body).not.toMatch(/Resumen de tu pedido/i);
    expect(decision.body).not.toMatch(/María Lentes/);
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
    expect(decision.body).toMatch(/Lo reviso/i);
    expect(decision.body).not.toMatch(/adelanto ok|aprobado|pago confirmado/i);
  });

  it("si el cliente dice que va a pagar, habla del adelanto y no pide pantallazo todavía", () => {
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
    expect(decision.body).toMatch(/BCP/);
    expect(decision.body).toMatch(/Banco de la Nación/);
    expect(decision.body).not.toMatch(/pantallazo/i);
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
    expect(body).toMatch(/gratis/i);
    expect(body).not.toMatch(/pago a destino/i);
  });
});

const flowWithPrice = flowKnowledgeFromTexts([
  "Lentes clásicos S/ 79 con envío Shalom",
]);

function replyTo(inboundText: string) {
  return decideSalesReply({
    inboundText,
    inboundType: "text",
    history: [],
    contact: emptyContact,
    lead: null,
    flow: flowWithPrice,
  });
}

describe("preguntas frecuentes de venta", () => {
  const cases: Array<{ question: string; expect: RegExp }> = [
    {
      question: "Qué incluye el kit de lentes y cómo es el servicio de envío.",
      expect: /negro polarizado.*gratis/i,
    },
    {
      question:
        "El kit 6 en 1 permite usar lentes graduados y cómo funciona el sistema de clips.",
      expect: /optica|medida/i,
    },
    {
      question: "Se pueden cambiar o personalizar las lentes del Kit 6 en 1.",
      expect: /configurados/i,
    },
    {
      question:
        "Se venden los componentes por separado o solo como kit completo.",
      expect: /kit completo/i,
    },
    {
      question: "Se venden los lentes de forma individual.",
      expect: /kit completo/i,
    },
    {
      question: "Qué incluye el Kit 6 en 1.",
      expect: /negro polarizado.*amarillo noche.*azul espejo.*plata espejo.*marr[oó]n/i,
    },
    {
      question: "De qué material están hechas las monturas y qué cubre la garantía.",
      expect: /acetato/i,
    },
    {
      question: "Qué características tiene el Lentes 6 en 1.",
      expect: /UV400|polarizados/i,
    },
    {
      question: "De qué color es la montura principal.",
      expect: /negra/i,
    },
    {
      question: "Son imantados los modelos.",
      expect: /imantados/i,
    },
    {
      question: "Tienen otros modelos o versiones para niños.",
      expect: /ninos|catálogo|catalogo/i,
    },
    {
      question: "Tienen lentes para cabezas grandes o que no aprieten.",
      expect: /flex|9818/i,
    },
    {
      question: "Los lentes 6 en 1 incluyen tiras cambiables.",
      expect: /tiras/i,
    },
    {
      question: "Cómo se realiza el cambio de lentes.",
      expect: /arriba hacia abajo/i,
    },
    {
      question: "Cómo debo limpiar mis lentes.",
      expect: /jab[oó]n/i,
    },
    {
      question: "Los lentes vienen con medida.",
      expect: /[oó]ptica/i,
    },
    {
      question: "Los lentes 6en1 tienen medida automática.",
      expect: /no existe medida autom[aá]tica/i,
    },
    {
      question: "Puedo usar mis lentes bifocales en la montura.",
      expect: /bifocal/i,
    },
    {
      question: "Dónde encuentro la medida de mis lentes actuales.",
      expect: /brazo/i,
    },
    {
      question: "Dónde está el código si perdí el empaque.",
      expect: /brazo/i,
    },
    {
      question: "Qué información necesito para el envío.",
      expect: /nombre completo.*DNI.*celular.*agencia Shalom/i,
    },
    {
      question: "Cómo funciona el proceso de compra y entrega.",
      expect: /adelanto es S\/ 20/i,
    },
    {
      question: "Cuál es el tiempo de entrega.",
      expect: /2 a 3 d[ií]as h[aá]biles/i,
    },
    {
      question: "Desde dónde realizan los envíos.",
      expect: /Tacna/i,
    },
    {
      question: "Cómo verifican el tamaño antes del envío.",
      expect: /brazo/i,
    },
    {
      question: "Qué sucede si no puedo recoger inmediatamente.",
      expect: /saldo pendiente/i,
    },
    {
      question: "Cómo funciona el pago final al recoger.",
      expect: /saldo.*gratis/i,
    },
    {
      question: "Cómo encuentro la agencia SHALOM más cercana.",
      expect: /ubicaci[oó]n/i,
    },
    {
      question: "Cómo se selecciona agencia para provincias.",
      expect: /provincias/i,
    },
    {
      question: "Qué hago si el paquete no está a mi nombre.",
      expect: /nombre/i,
    },
    {
      question: "Cuánto tarda y qué hago si hay retraso.",
      expect: /agencia|inventario/i,
    },
    {
      question: "Ofrecen descuentos por varios modelos.",
      expect: /negocian/i,
    },
    {
      question: "Dónde están ubicados y por qué esos precios.",
      expect: /zona franca/i,
    },
    {
      question: "Qué cubre la garantía.",
      expect: /transporte/i,
    },
    {
      question: "Los lentes 6 en 1 tienen garantía.",
      expect: /garant[ií]a/i,
    },
    {
      question: "Cómo garantizan la calidad antes de vender.",
      expect: /probamos/i,
    },
  ];

  it.each(cases)("contesta: $question", ({ question, expect: pattern }) => {
    const decision = replyTo(question);
    expect(decision.body).toMatch(pattern);
    expect(decision.body).not.toMatch(/destino/i);
    expect(decision.body).not.toMatch(/dorad/i);
    expect(decision.body).not.toMatch(/clara, negra/i);
    expect(decision.body).not.toMatch(/Te leí/i);
    expect(decision.body).not.toMatch(/ciudad Ninos|Ninos|El Envio|Cabezas Grandes/i);
  });
});

describe("ramas que antes fallaban", () => {
  it("dice que el envío es gratis", () => {
    const decision = replyTo("el envío es gratis?");
    expect(decision.body).toMatch(/gratis/i);
    expect(decision.body).not.toMatch(/destino/i);
    expect(decision.body).not.toMatch(/flete se paga/i);
  });

  it("contesta el plazo cuando preguntan cuánto tarda en llegar", () => {
    const decision = replyTo("cuánto tarda en llegar");
    expect(decision.body).toMatch(/2 a 3 d[ií]as h[aá]biles/i);
    expect(decision.body).not.toMatch(/S\/ 79/);
    expect(decision.body).not.toMatch(/precio/i);
  });

  it("nombra los clips del kit 6 en 1", () => {
    const decision = replyTo("qué clips trae");
    expect(decision.body).toMatch(/negro polarizado/i);
    expect(decision.body).toMatch(/amarillo noche/i);
    expect(decision.body).toMatch(/azul espejo/i);
    expect(decision.body).toMatch(/plata espejo/i);
    expect(decision.body).toMatch(/marr[oó]n/i);
    expect(decision.body).not.toMatch(/dorad/i);
  });

  it("ofrece modelos para niños y no toma Ninos como ciudad", () => {
    const decision = replyTo("tienen modelos para niños");
    expect(decision.body).toMatch(/ninos|niños/i);
    expect(decision.body).toMatch(/catalogo|catálogo/i);
    expect(decision.body).not.toMatch(/envio a Ninos/i);
    expect(decision.body).not.toMatch(/Anotado, envío a Ninos/i);
  });

  it("pide los datos de envío y no toma El Envio como ciudad", () => {
    const decision = replyTo("qué información necesito para el envío");
    expect(decision.body).toMatch(/nombre completo/i);
    expect(decision.body).toMatch(/DNI/);
    expect(decision.body).toMatch(/celular/i);
    expect(decision.body).toMatch(/agencia Shalom/i);
    expect(decision.body).not.toMatch(/El Envio/i);
  });

  it("explica el pago final al recoger y no el adelanto", () => {
    const decision = replyTo("cómo funciona el pago final al recoger");
    expect(decision.body).toMatch(/saldo/i);
    expect(decision.body).toMatch(/gratis/i);
    expect(decision.body).not.toMatch(/adelanto es de S\/ 20/i);
  });

  it("recomienda talla para cabezas grandes y no anota esa ciudad", () => {
    const decision = replyTo("tienen lentes para cabezas grandes");
    expect(decision.body).toMatch(/flex|9818/i);
    expect(decision.body).not.toMatch(/Cabezas Grandes/i);
  });

  it("explica la agencia en provincias y no toma Provincias como ciudad", () => {
    const decision = replyTo("cómo se selecciona agencia para provincias");
    expect(decision.body).toMatch(/provincias/i);
    expect(decision.body).toMatch(/agencia/i);
    expect(decision.body).not.toMatch(/envio a Provincias/i);
  });

  it("conserva el precio S/ 79 del flujo cuando preguntan el costo", () => {
    const decision = replyTo("¿Cuánto cuestan?");
    expect(decision.body).toMatch(/S\/79|S\/ 79/);
    expect(decision.body).toMatch(/gratis/i);
  });

  it("contesta el modelo del kit y no saluda con Hola", () => {
    const decision = replyTo("modelo de los lentes?");
    expect(decision.body).toMatch(/kit 6 en 1/i);
    expect(decision.body).toMatch(/negro polarizado/i);
    expect(decision.body).toMatch(/amarillo noche/i);
    expect(decision.body).toMatch(/azul espejo/i);
    expect(decision.body).toMatch(/plata espejo/i);
    expect(decision.body).toMatch(/marr[oó]n/i);
    expect(decision.body).not.toMatch(/^Hola\./);
    expect(decision.body).not.toMatch(/dorad/i);
  });

  it("sigue saludando con Hola cuando el cliente solo saluda", () => {
    const decision = replyTo("Hola");
    expect(decision.body).toMatch(/^Hola\./);
    expect(decision.body).not.toMatch(/kit 6 en 1/i);
  });
});

const closeNow = new Date("2026-12-29T20:00:00.000Z");

const completeContact = {
  name: "María Lentes",
  documentNumber: null,
  phoneE164: "+51987654321",
};

const savedYape = {
  method: "yape" as const,
  holderName: "Titular de prueba",
  accountNumber: "900000001",
  cci: null,
};

function closeReply(
  inboundText: string,
  extra?: {
    history?: Array<{
      direction: "inbound" | "outbound";
      messageType: string;
      bodyText: string | null;
    }>;
    paymentAccounts?: PaymentAccountDetails[];
  },
) {
  return decideSalesReply({
    inboundText,
    inboundType: "text",
    history: extra?.history ?? [],
    contact: completeContact,
    lead: null,
    flow: null,
    paymentAccounts: extra?.paymentAccounts ?? [],
    now: closeNow,
  });
}

describe("cierre del adelanto", () => {
  it("no resume con el nombre del perfil si todavía no preguntó el nombre", () => {
    const decision = decideSalesReply({
      inboundText: "45678912 - shalom Av Parra",
      inboundType: "text",
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Arequipa",
        },
        {
          direction: "outbound",
          messageType: "text",
          bodyText:
            "Anotado, envío a Arequipa por Shalom, envío gratis. Para el envío necesito DNI, agencia Shalom.",
        },
      ],
      contact: {
        name: "Atención al Cliente",
        documentNumber: null,
        phoneE164: "+51987654321",
      },
      lead: null,
      flow: null,
      now: closeNow,
    });
    expect(decision.body).toMatch(/nombre completo/i);
    expect(decision.body).not.toMatch(/Resumen de tu pedido/i);
    expect(decision.body).not.toMatch(/Atención al Cliente/);
  });

  it("usa el nombre que escribió el cliente y no el del perfil", () => {
    const decision = decideSalesReply({
      inboundText: "Lucía Vargas Soto",
      inboundType: "text",
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Arequipa",
        },
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "45678912 - shalom Av Parra",
        },
        {
          direction: "outbound",
          messageType: "text",
          bodyText: "Para el envío necesito nombre completo.",
        },
      ],
      contact: {
        name: "Atención al Cliente",
        documentNumber: "45678912",
        phoneE164: "+51987654321",
        city: "Arequipa",
        shalomAgency: "Av Parra",
      },
      lead: null,
      flow: null,
      now: closeNow,
    });
    expect(decision.body).toMatch(/Resumen de tu pedido/i);
    expect(decision.body).toMatch(/Nombre: Lucía Vargas Soto/);
    expect(decision.body).not.toMatch(/Atención al Cliente/);
    expect(decision.body).toMatch(/987654321/);
    expect(
      collectSaleCaptureFacts({
        inboundText: "Lucía Vargas Soto",
        inboundType: "text",
        history: [
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Arequipa",
          },
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "45678912 - shalom Av Parra",
          },
          {
            direction: "outbound",
            messageType: "text",
            bodyText: "Para el envío necesito nombre completo.",
          },
        ],
        contact: {
          name: "Atención al Cliente",
          documentNumber: "45678912",
          phoneE164: "+51987654321",
          city: "Arequipa",
          shalomAgency: "Av Parra",
        },
        lead: null,
        flow: null,
      }),
    ).toMatchObject({ name: "Lucía Vargas Soto" });
  });

  it("resume los cuatro datos y pregunta el medio sin pedir pantallazo", () => {
    const decision = closeReply(
      "Mi DNI es 45678912. Agencia Shalom Av Parra",
      {
        history: [
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Me llamo María Lentes",
          },
        ],
      },
    );
    expect(decision.body).toMatch(/Resumen de tu pedido/i);
    expect(decision.body).toMatch(/María Lentes/);
    expect(decision.body).toMatch(/45678912/);
    expect(decision.body).toMatch(/987654321/);
    expect(decision.body).toMatch(/Agencia Shalom: AV PARRA 379/);
    expect(decision.body).not.toMatch(/Agencia Shalom: Shalom\.?$/m);
    expect(decision.body).toMatch(/29 de diciembre de 2026/);
    expect(decision.body).toMatch(/Yape, BCP o Banco de la Nación/);
    expect(decision.body).toMatch(/S\/ 20/);
    expect(decision.body).toMatch(/gratis/i);
    expect(decision.body).not.toMatch(/pantallazo/i);
    expect(decision.body).not.toMatch(/destino/i);
    expect(decision.internalNote).toBeFalsy();
  });

  it("si elige Yape y no hay datos guardados, no inventa números y avisa en el chat interno", () => {
    const decision = closeReply("Yape", {
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Me llamo María Lentes",
        },
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Mi DNI es 45678912. Agencia Shalom Av Parra",
        },
        {
          direction: "outbound",
          messageType: "text",
          bodyText:
            "Resumen de tu pedido. ¿Por qué medio de pago deseas realizar el adelanto de S/ 20?",
        },
      ],
    });
    expect(decision.body).toMatch(/Yape/);
    expect(decision.body).not.toMatch(/pantallazo/i);
    expect(decision.body).not.toMatch(/\d{8,}/);
    expect(decision.internalNote).toMatch(/Chat interno/i);
    expect(decision.internalNote).toMatch(/Yape/);
    expect(decision.internalNote).not.toMatch(/\d{6,}/);
  });

  it("si elige Yape y los datos están guardados, envía esos datos y recién pide el pantallazo", () => {
    const decision = closeReply("Yape", {
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Me llamo María Lentes",
        },
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Mi DNI es 45678912. Agencia Shalom Av Parra",
        },
      ],
      paymentAccounts: [savedYape],
    });
    expect(decision.body).toMatch(/Titular de prueba/);
    expect(decision.body).toMatch(/900000001/);
    expect(decision.body).toMatch(/pantallazo/i);
    expect(decision.internalNote).toBeFalsy();
  });

  it("si elige BCP y hay datos guardados, envía titular y cuenta", () => {
    const decision = closeReply("BCP", {
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Me llamo María Lentes",
        },
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Mi DNI es 45678912. Agencia Shalom Av Parra",
        },
      ],
      paymentAccounts: [
        {
          method: "bcp",
          holderName: "Titular BCP de prueba",
          accountNumber: "19100000000000",
          cci: "00219100000000000000",
        },
      ],
    });
    expect(decision.body).toMatch(/BCP/);
    expect(decision.body).toMatch(/Titular BCP de prueba/);
    expect(decision.body).toMatch(/19100000000000/);
    expect(decision.body).toMatch(/pantallazo/i);
  });

  it("si elige Banco de la Nación sin datos, no inventa la cuenta", () => {
    const decision = closeReply("Banco de la Nación", {
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Me llamo María Lentes",
        },
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Mi DNI es 45678912. Agencia Shalom Av Parra",
        },
      ],
    });
    expect(decision.body).toMatch(/Banco de la Nación/);
    expect(decision.body).not.toMatch(/\d{8,}/);
    expect(decision.internalNote).toMatch(/Banco de la Nación/);
  });

  it("guarda la sede cuando el cliente escribe Agencia Shalom y el nombre en otra línea", () => {
    const decision = closeReply(
      "Mi DNI es 45678912.\nAgencia Shalom.\nAv Parra",
      {
        history: [
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Me llamo María Lentes",
          },
        ],
      },
    );
    expect(decision.body).toMatch(/Resumen de tu pedido/i);
    expect(decision.body).toMatch(/Agencia Shalom: AV PARRA 379/);
    expect(decision.body).not.toMatch(/Agencia Shalom: Shalom\.?$/m);
  });

  it("guarda la sede si primero mandó Agencia Shalom. y después el nombre", () => {
    const decision = closeReply("Av Parra", {
      history: [
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Me llamo María Lentes",
        },
        {
          direction: "inbound",
          messageType: "text",
          bodyText: "Mi DNI es 45678912. Agencia Shalom.",
        },
      ],
    });
    expect(decision.body).toMatch(/Resumen de tu pedido/i);
    expect(decision.body).toMatch(/Agencia Shalom: AV PARRA 379/);
    expect(decision.body).not.toMatch(/Agencia Shalom: Shalom\.?$/m);
  });

  it("si dice Yape antes de completar los datos, no manda números de pago", () => {
    const decision = decideSalesReply({
      inboundText: "Yape",
      inboundType: "text",
      history: [],
      contact: emptyContact,
      lead: null,
      flow: null,
      paymentAccounts: [savedYape],
      now: closeNow,
    });
    expect(decision.body).toMatch(/DNI|agencia/i);
    expect(decision.body).not.toMatch(/900000001/);
    expect(decision.body).not.toMatch(/pantallazo/i);
  });
});

describe("collectSaleCaptureFacts", () => {
  it("pide nombre, DNI, celular, ciudad y agencia antes de registrar", () => {
    expect(
      collectSaleCaptureFacts({
        inboundText: "Mi DNI es 45678912. Agencia Shalom Av Parra",
        inboundType: "text",
        history: [],
        contact: emptyContact,
        lead: null,
        flow: null,
      }),
    ).toBeNull();
  });

  it("junta los cinco datos del chat", () => {
    expect(
      collectSaleCaptureFacts({
        inboundText: "Mi DNI es 45678912. Agencia Shalom Av Parra",
        inboundType: "text",
        history: [
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Arequipa",
          },
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Me llamo María Lentes",
          },
        ],
        contact: emptyContact,
        lead: null,
        flow: null,
      }),
    ).toEqual({
      name: "María Lentes",
      dni: "45678912",
      phone: "+51987654321",
      city: "Arequipa",
      agency: "AV PARRA 379",
    });
  });

  it("convierte Av Parra en Arequipa al nombre exacto y no inventa si no hay una sola coincidencia", () => {
    expect(
      collectSaleCaptureFacts({
        inboundText: "Av Parra",
        inboundType: "text",
        history: [
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Arequipa",
          },
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Me llamo María Lentes. Mi DNI es 45678912. Agencia Shalom.",
          },
        ],
        contact: emptyContact,
        lead: null,
        flow: null,
      }),
    ).toMatchObject({ city: "Arequipa", agency: "AV PARRA 379" });

    expect(
      collectSaleCaptureFacts({
        inboundText: "Mi DNI es 45678912. Agencia Shalom Cayma",
        inboundType: "text",
        history: [
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Arequipa",
          },
          {
            direction: "inbound",
            messageType: "text",
            bodyText: "Me llamo María Lentes",
          },
        ],
        contact: emptyContact,
        lead: null,
        flow: null,
      }),
    ).toBeNull();
  });
});
