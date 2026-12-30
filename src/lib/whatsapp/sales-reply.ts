/**
 * Respuesta de venta por WhatsApp: lee el mensaje del cliente y el historial.
 * No recorre pasos fijos de un flujo.
 */

import {
  detectPaymentMethod,
  formatPaymentAccountReply,
  isPaymentAccountReady,
  missingPaymentAccountCustomerReply,
  missingPaymentAccountInternalNote,
  paymentAccountFor,
  type PaymentAccountDetails,
} from "@/lib/payments/accounts";
import { resolveLusofiAgency } from "@/lib/lusofi/agency";
import { FREE_SHIPPING_LINE, matchSalesFaq } from "./sales-faq";

export type SalesTurn = {
  direction: "inbound" | "outbound";
  messageType: string;
  bodyText: string | null;
};

export type SalesLeadContext = {
  amount: number | null;
  depositAmount: number | null;
  paymentStatus: string | null;
  shalomGuide: string | null;
  shalomKey: string | null;
  shalomTracking: string | null;
  stageName: string | null;
};

export type SalesContactContext = {
  name: string | null;
  documentNumber: string | null;
  phoneE164: string | null;
  city?: string | null;
  shalomAgency?: string | null;
};

export type SalesFlowKnowledge = {
  texts: string[];
  priceHints: string[];
};

export type SalesReplyInput = {
  inboundText: string | null;
  inboundType: string;
  history: SalesTurn[];
  contact: SalesContactContext;
  lead: SalesLeadContext | null;
  flow: SalesFlowKnowledge | null;
  paymentAccounts?: PaymentAccountDetails[] | null;
  now?: Date;
};

export type SalesReplyDecision = {
  body: string;
  sendTrustMedia: boolean;
  internalNote?: string | null;
};

const DEFAULT_DEPOSIT_SOLES = 20;

const PERU_CITIES = [
  "lima",
  "arequipa",
  "trujillo",
  "chiclayo",
  "piura",
  "cusco",
  "cuzco",
  "iquitos",
  "huancayo",
  "tacna",
  "pucallpa",
  "ica",
  "juliaca",
  "cajamarca",
  "chimbote",
  "ayacucho",
  "puno",
  "tarapoto",
  "huanuco",
  "sullana",
  "chincha",
  "huaraz",
  "tumbes",
  "moquegua",
  "ilo",
  "abancay",
  "puerto maldonado",
  "moyobamba",
  "cerro de pasco",
  "huacho",
  "barranca",
  "canete",
  "callao",
];

export function normalizeSalesText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function inboundBlob(input: SalesReplyInput): string {
  const parts = [
    ...input.history
      .filter((turn) => turn.direction === "inbound")
      .map((turn) => turn.bodyText ?? ""),
    input.inboundText ?? "",
  ];
  return parts.join(" \n ");
}

function outboundBlob(history: SalesTurn[]): string {
  return history
    .filter((turn) => turn.direction === "outbound")
    .map((turn) => turn.bodyText ?? "")
    .join(" \n ");
}

function extractPriceHints(texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) {
    const matches = text.match(/s\/\s*\.?\s*\d+(?:[.,]\d+)?/gi) ?? [];
    for (const match of matches) found.add(match.replace(/\s+/g, ""));
  }
  return [...found];
}

export function flowKnowledgeFromTexts(texts: string[]): SalesFlowKnowledge {
  const cleaned = texts.map((text) => text.trim()).filter(Boolean);
  return { texts: cleaned, priceHints: extractPriceHints(cleaned) };
}

function knownCityFromCandidate(candidate: string): string | null {
  const known = PERU_CITIES.find(
    (city) => candidate === city || candidate.startsWith(`${city} `),
  );
  return known ? titleCity(known) : null;
}

function extractCity(text: string): string | null {
  const normalized = normalizeSalesText(text);
  const labeled = normalized.match(
    /(?:soy de|vivo en|estoy en|envio a|enviar a|mandar a|ciudad de)\s+([a-z ]{3,30})/,
  );
  if (labeled?.[1]) {
    const known = knownCityFromCandidate(labeled[1].trim());
    if (known) return known;
  }
  const paraCity = normalized.match(/\bpara\s+([a-z ]{3,30})$/);
  if (paraCity?.[1]) {
    const known = knownCityFromCandidate(paraCity[1].trim());
    if (known) return known;
  }
  for (const city of PERU_CITIES) {
    const pattern = new RegExp(`(?:^|\\b)${city}(?:\\b|$)`);
    if (pattern.test(normalized) && normalized.split(" ").length <= 6) {
      return titleCity(city);
    }
  }
  return null;
}

function titleCity(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function extractDni(text: string): string | null {
  const match = text.match(/\b(\d{8})\b/);
  return match?.[1] ?? null;
}

function extractPhone(text: string): string | null {
  const match = text.replace(/\s+/g, "").match(/(?:\+?51)?(9\d{8})/);
  return match?.[1] ?? null;
}

function extractName(text: string): string | null {
  const match = text.match(
    /(?:me llamo|mi nombre(?: completo)? es|soy|nombre(?: completo)?\s*[:\-])\s+([A-Za-zÁÉÍÓÚáéíóúÑñ ]{2,60})/i,
  );
  if (!match?.[1]) return null;
  const name = match[1].trim().replace(/\s+/g, " ");
  const normalized = normalizeSalesText(name);
  if (PERU_CITIES.includes(normalized) || normalized.startsWith("de ")) {
    return null;
  }
  return name;
}

function looksLikeFullName(text: string): string | null {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.includes("?") || /\d/.test(trimmed)) return null;
  if (
    !/^[A-Za-zÁÉÍÓÚáéíóúÑñ]+(?:[ '\-][A-Za-zÁÉÍÓÚáéíóúÑñ]+)+$/.test(trimmed)
  ) {
    return null;
  }
  const words = trimmed.split(" ");
  if (words.length < 2 || words.length > 6) return null;
  const normalized = normalizeSalesText(trimmed);
  if (PERU_CITIES.includes(normalized) || extractCity(trimmed)) return null;
  if (
    /\b(shalom|agencia|dni|celular|yape|bcp|nacion|hola|buenas|lentes|envio|precio|ciudad|gracias|nombre)\b/.test(
      normalized,
    )
  ) {
    return null;
  }
  if (matchSalesFaq(normalized) || detectPaymentMethod(trimmed)) return null;
  return trimmed;
}

/** El nombre del pedido sale de lo que escribió el cliente, no del perfil de WhatsApp. */
function collectCustomerName(input: SalesReplyInput): string | null {
  const turns: SalesTurn[] = [
    ...input.history,
    {
      direction: "inbound",
      messageType: input.inboundType,
      bodyText: input.inboundText,
    },
  ];
  let name: string | null = null;
  for (const turn of turns) {
    if (turn.direction !== "inbound") continue;
    const text = turn.bodyText ?? "";
    const explicit = extractName(text);
    if (explicit) {
      name = explicit;
      continue;
    }
    const bare = looksLikeFullName(text);
    if (bare) name = bare;
  }
  return name;
}

const AGENCY_NAME_STOP =
  /^(shalom|agencia|es|la|el|de|mas cercana|cercana|para provincias|provincias)$/;

function tidyAgencyName(raw: string): string | null {
  let name = raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[:.\-,\s]+/, "")
    .replace(/[:.\-,\s]+$/, "");
  name = name.replace(/^shalom\s+/i, "").trim();
  name = name.replace(/^(es|la|el)\s+/i, "").trim();
  if (!name) return null;
  const normalized = normalizeSalesText(name);
  if (normalized.length < 2) return null;
  if (AGENCY_NAME_STOP.test(normalized)) return null;
  if (/^(es |a todo|mas cercana|para provincia|gratis|todo el peru)/.test(normalized)) {
    return null;
  }
  if (/\b(gratis|todo el peru|mas cercana)\b/.test(normalized)) return null;
  return name;
}

function extractAgency(text: string): string | null {
  const labeled = [
    ...text.matchAll(
      /agencia\s*[:.\-]?\s*(?:shalom\b\s*[:.\-,\s]*)?(?:(?:es|la|el)\s+)?([^\n?]{2,60})/gi,
    ),
  ];
  for (let i = labeled.length - 1; i >= 0; i -= 1) {
    const match = labeled[i];
    const candidate = tidyAgencyName(match?.[1] ?? "");
    if (candidate) return candidate;
    const after = text.slice((match?.index ?? 0) + (match?.[0].length ?? 0));
    const nextLine = after.match(/^\s*\n\s*([^\n?]{2,60})/);
    const fromNext = nextLine?.[1] ? tidyAgencyName(nextLine[1]) : null;
    if (fromNext) return fromNext;
  }

  const shalomNamed = [
    ...text.matchAll(
      /\bshalom\b\s*[:.\-,\s]+([A-Za-zÁÉÍÓÚáéíóúÑñ0-9][^\n?]{1,50})/gi,
    ),
  ];
  for (let i = shalomNamed.length - 1; i >= 0; i -= 1) {
    const candidate = tidyAgencyName(shalomNamed[i]?.[1] ?? "");
    if (candidate) return candidate;
  }
  return null;
}

function isIncompleteAgencyAttempt(text: string): boolean {
  if (!text.trim() || text.includes("?")) return false;
  if (extractAgency(text)) return false;
  return /\bagencia\b|\bshalom\b/i.test(text);
}

function looksLikeSedeOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.includes("?") || trimmed.length > 40) return false;
  if (extractDni(trimmed) || extractPhone(trimmed) || extractName(trimmed)) {
    return false;
  }
  if (detectPaymentMethod(trimmed)) return false;
  if (matchSalesFaq(normalizeSalesText(trimmed))) return false;
  const normalized = normalizeSalesText(trimmed);
  if (
    /hola|buenas|yape|bcp|nacion|precio|modelo|lentes|ciudad|envio|dni|celular/.test(
      normalized,
    )
  ) {
    return false;
  }
  if (normalized.split(" ").length > 5) return false;
  return Boolean(tidyAgencyName(trimmed));
}

function collectAgency(input: SalesReplyInput): string | null {
  const texts = [
    ...input.history
      .filter((turn) => turn.direction === "inbound")
      .map((turn) => turn.bodyText ?? ""),
    input.inboundText ?? "",
  ];
  let agency: string | null = null;
  let awaitingSede = false;
  for (const text of texts) {
    if (!text.trim()) continue;
    const extracted = extractAgency(text);
    if (extracted) {
      agency = extracted;
      awaitingSede = false;
      continue;
    }
    if (isIncompleteAgencyAttempt(text)) {
      awaitingSede = true;
      continue;
    }
    if (awaitingSede && looksLikeSedeOnly(text)) {
      agency = tidyAgencyName(text);
      awaitingSede = false;
    }
  }
  return agency;
}

type SalesFacts = {
  city: string | null;
  dni: string | null;
  phone: string | null;
  name: string | null;
  agency: string | null;
  sentImage: boolean;
  askedPrice: boolean;
};

function collectCity(input: SalesReplyInput): string | null {
  const texts = [
    ...input.history
      .filter((turn) => turn.direction === "inbound")
      .map((turn) => turn.bodyText ?? ""),
    input.inboundText ?? "",
  ];
  let city = input.contact.city || null;
  for (const text of texts) {
    const found = extractCity(text);
    if (found) city = found;
  }
  return city;
}

function collectFacts(input: SalesReplyInput): SalesFacts {
  const blob = inboundBlob(input);
  const historyHasImage = input.history.some(
    (turn) =>
      turn.direction === "inbound" &&
      (turn.messageType === "image" ||
        (turn.bodyText ?? "").toLowerCase().includes("[imagen]")),
  );
  const city = collectCity(input);
  const writtenAgency =
    collectAgency(input) || input.contact.shalomAgency || null;
  return {
    city,
    dni: input.contact.documentNumber || extractDni(blob),
    phone: input.contact.phoneE164 || extractPhone(blob),
    name: collectCustomerName(input),
    agency: resolveLusofiAgency(writtenAgency, city),
    sentImage:
      input.inboundType === "image" ||
      historyHasImage ||
      (input.inboundText ?? "").toLowerCase().includes("[imagen]"),
    askedPrice: asksPrice(normalizeSalesText(blob)),
  };
}

function priceLine(input: SalesReplyInput): string {
  if (input.lead?.amount != null) {
    return `El precio de tu pedido queda en S/ ${formatSoles(input.lead.amount)}.`;
  }
  const hints = input.flow?.priceHints ?? [];
  if (hints.length > 0) {
    return `Según la oferta actual, el precio está en ${hints.slice(0, 3).join(", ")}.`;
  }
  const flowPriceText = (input.flow?.texts ?? []).find((text) =>
    /precio|s\//i.test(text),
  );
  if (flowPriceText) return flowPriceText;
  return "El precio depende del modelo. Dime cuál te interesa y te confirmo el monto exacto.";
}

function formatSoles(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function depositAmount(input: SalesReplyInput): number {
  if (input.lead?.depositAmount != null && input.lead.depositAmount > 0) {
    return input.lead.depositAmount;
  }
  return DEFAULT_DEPOSIT_SOLES;
}

function missingDataLine(facts: SalesFacts): string | null {
  const missing: string[] = [];
  if (!facts.name) missing.push("nombre completo");
  if (!facts.dni) missing.push("DNI");
  if (!facts.phone) missing.push("celular");
  if (!facts.agency) missing.push("agencia Shalom");
  if (missing.length === 0) return null;
  return `Para el envío necesito ${missing.join(", ")}.`;
}

function hasCompleteSaleData(facts: SalesFacts): boolean {
  return Boolean(facts.name && facts.dni && facts.phone && facts.agency);
}

export type SaleCaptureFacts = {
  name: string;
  dni: string;
  phone: string;
  city: string;
  agency: string;
};

/** Datos listos para guardar en el contacto y registrar la venta. */
export function collectSaleCaptureFacts(
  input: SalesReplyInput,
): SaleCaptureFacts | null {
  const facts = collectFacts(input);
  if (!facts.name || !facts.dni || !facts.phone || !facts.city || !facts.agency) {
    return null;
  }
  return {
    name: facts.name,
    dni: facts.dni,
    phone: facts.phone,
    city: facts.city,
    agency: facts.agency,
  };
}

function displayPhone(phone: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("51") && digits.length === 11) return digits.slice(2);
  return phone;
}

export function formatSaleDate(now: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
}

function paymentMethodQuestion(amount: number): string {
  return `¿Por qué medio de pago deseas realizar el adelanto de S/ ${formatSoles(amount)}? Puedes elegir Yape, BCP o Banco de la Nación.`;
}

function buildCloseSummary(
  facts: SalesFacts,
  input: SalesReplyInput,
): string {
  const amount = depositAmount(input);
  return [
    "Resumen de tu pedido:",
    `Nombre: ${facts.name}`,
    `DNI: ${facts.dni}`,
    `Celular: ${displayPhone(facts.phone)}`,
    `Agencia Shalom: ${facts.agency}`,
    `Fecha: ${formatSaleDate(input.now ?? new Date())}`,
    "",
    FREE_SHIPPING_LINE,
    paymentMethodQuestion(amount),
  ].join("\n");
}

function alreadyAskedPaymentMethod(outbound: string): boolean {
  return /medio de pago|yape, bcp o banco de la nacion/.test(outbound);
}

function replyForChosenMethod(
  method: NonNullable<ReturnType<typeof detectPaymentMethod>>,
  input: SalesReplyInput,
): SalesReplyDecision {
  const amount = formatSoles(depositAmount(input));
  const account = paymentAccountFor(input.paymentAccounts, method);
  if (isPaymentAccountReady(account) && account) {
    return {
      body: formatPaymentAccountReply({ account, depositSoles: amount }),
      sendTrustMedia: false,
    };
  }
  return {
    body: missingPaymentAccountCustomerReply(method, amount),
    sendTrustMedia: false,
    internalNote: missingPaymentAccountInternalNote(method),
  };
}

function matches(text: string, pattern: RegExp): boolean {
  return pattern.test(normalizeSalesText(text));
}

function asksPrice(normalized: string): boolean {
  if (/tarda|demora|tiempo de entrega|plazo/.test(normalized)) return false;
  if (/cuanto falta|falta pagar/.test(normalized)) return false;
  return /precio|cuanto|cuesta|costo|vale|oferta/.test(normalized);
}

function asksDeposit(normalized: string): boolean {
  if (/pago final|al recoger|pago al recoger/.test(normalized)) return false;
  return /yape|adelanto|sena|deposito|como pago|pagar|\bpago\b|te pago/.test(
    normalized,
  );
}

/**
 * Elige una respuesta en español según lo que escribió el cliente.
 */
export function decideSalesReply(input: SalesReplyInput): SalesReplyDecision {
  const text = (input.inboundText ?? "").trim();
  const facts = collectFacts(input);
  const lead = input.lead;
  const outbound = normalizeSalesText(outboundBlob(input.history));

  if (lead?.paymentStatus === "pagado" && lead.shalomKey) {
    if (matches(text, /clave|recoger|recojo|retiro/)) {
      return {
        body: `Tu clave de recojo es ${lead.shalomKey}. Con eso retiras el paquete en la agencia Shalom.`,
        sendTrustMedia: false,
      };
    }
  }

  if (
    (lead?.shalomGuide || lead?.shalomTracking) &&
    matches(text, /guia|tracking|donde esta|cuando llega|ya salio|seguimiento/)
  ) {
    const guide = lead.shalomGuide ? `Guía: ${lead.shalomGuide}.` : "";
    const tracking = lead.shalomTracking
      ? ` Seguimiento: ${lead.shalomTracking}.`
      : "";
    return {
      body: `Tu pedido ya está en camino por Shalom. ${guide}${tracking}`.trim(),
      sendTrustMedia: false,
    };
  }

  if (input.inboundType === "image" || matches(text, /\[imagen\]|pantallazo|ya pague|ya deposite|comprobante/)) {
    if (lead?.paymentStatus === "adelanto_ok" || lead?.paymentStatus === "saldo_pendiente") {
      return {
        body: "Recibí el pantallazo del saldo. Lo reviso y, cuando esté confirmado, te envío la clave de recojo.",
        sendTrustMedia: false,
      };
    }
    return {
      body: "Recibí el pantallazo. Lo reviso para confirmar el adelanto. Si falta algún dato, mándame nombre, DNI, celular y agencia Shalom.",
      sendTrustMedia: false,
    };
  }

  if (matches(text, /foto|fotos|video|videos|confianza|son reales|como se ven/)) {
    return {
      body: "Claro. Te envío fotos y video de confianza de pedidos reales, si ya están cargados. Si quieres, dime el modelo o a qué ciudad lo enviamos.",
      sendTrustMedia: true,
    };
  }

  const chosenMethod = detectPaymentMethod(text);
  if (chosenMethod) {
    if (!hasCompleteSaleData(facts)) {
      const missing = missingDataLine(facts);
      return {
        body: `Para el adelanto de S/ ${formatSoles(depositAmount(input))} primero necesito tus datos de envío. ${missing ?? ""}`.trim(),
        sendTrustMedia: false,
      };
    }
    return replyForChosenMethod(chosenMethod, input);
  }

  const faqAnswer = matchSalesFaq(normalizeSalesText(text));
  if (faqAnswer) {
    return { body: faqAnswer, sendTrustMedia: false };
  }

  if (asksPrice(normalizeSalesText(text))) {
    const cityBit = facts.city
      ? ` El envío a ${facts.city} por Shalom es gratis.`
      : ` ${FREE_SHIPPING_LINE}`;
    return {
      body: `${priceLine(input)}${cityBit} Si te parece, te indico el adelanto para separarlo.`,
      sendTrustMedia: false,
    };
  }

  const providedSede =
    looksLikeSedeOnly(text) &&
    Boolean(facts.agency) &&
    resolveLusofiAgency(tidyAgencyName(text), facts.city) === facts.agency;
  const providedData =
    extractDni(text) ||
    extractName(text) ||
    looksLikeFullName(text) ||
    extractAgency(text) ||
    providedSede ||
    (extractPhone(text) && /\d{8,}/.test(text));
  if (providedData) {
    const missing = missingDataLine(facts);
    if (missing) {
      return {
        body: `Gracias, ya anoté lo que enviaste. ${missing}`,
        sendTrustMedia: false,
      };
    }
    return {
      body: buildCloseSummary(facts, input),
      sendTrustMedia: false,
    };
  }

  if (matches(text, /ciudad|envio|enviar|llega|shalom|provincia|flete|destino|gratis/)) {
    if (facts.city) {
      const missing = missingDataLine(facts);
      return {
        body: missing
          ? `Perfecto, enviamos a ${facts.city} por Shalom. ${FREE_SHIPPING_LINE} ${missing}`.trim()
          : buildCloseSummary(facts, input),
        sendTrustMedia: false,
      };
    }
    return {
      body: `${FREE_SHIPPING_LINE} ¿A qué ciudad te lo mando?`,
      sendTrustMedia: false,
    };
  }

  if (asksDeposit(normalizeSalesText(text))) {
    const amount = depositAmount(input);
    if (hasCompleteSaleData(facts)) {
      return {
        body: buildCloseSummary(facts, input),
        sendTrustMedia: false,
      };
    }
    const missing = missingDataLine(facts);
    return {
      body: `Para separar el pedido el adelanto es de S/ ${formatSoles(amount)}. ${paymentMethodQuestion(amount)} ${missing ?? ""} El saldo se paga cuando llega a tu ciudad.`.replace(/\s+/g, " ").trim(),
      sendTrustMedia: false,
    };
  }

  if (matches(text, /saldo|el resto|cuanto falta|falta pagar/)) {
    if (lead?.amount != null) {
      const balance =
        Math.round((lead.amount - (lead.depositAmount ?? 0)) * 100) / 100;
      return {
        body: `Cuando el paquete llegue a tu ciudad, el saldo es S/ ${formatSoles(balance)}. Después de ese pago te envío la clave de recojo.`,
        sendTrustMedia: false,
      };
    }
    return {
      body: "El saldo se paga cuando el pedido llega a tu ciudad. Luego te envío la clave para recoger en Shalom.",
      sendTrustMedia: false,
    };
  }

  if (matches(text, /clave|recoger|recojo/)) {
    if (lead?.shalomKey && lead.paymentStatus === "pagado") {
      return {
        body: `Tu clave de recojo es ${lead.shalomKey}.`,
        sendTrustMedia: false,
      };
    }
    return {
      body: "La clave de recojo te la envío cuando el saldo esté pagado, al llegar el paquete a tu ciudad.",
      sendTrustMedia: false,
    };
  }

  if (matches(text, /guia|tracking/)) {
    if (lead?.shalomGuide) {
      return {
        body: `Tu guía Shalom es ${lead.shalomGuide}.`,
        sendTrustMedia: false,
      };
    }
    return {
      body: "Cuando despachemos el pedido te paso la guía Shalom por aquí.",
      sendTrustMedia: false,
    };
  }

  if (facts.city && matches(text, new RegExp(normalizeSalesText(facts.city)))) {
    const missing = missingDataLine(facts);
    return {
      body: missing
        ? `Anotado, envío a ${facts.city} por Shalom, envío gratis. ${missing}`
        : buildCloseSummary(facts, input),
      sendTrustMedia: false,
    };
  }

  if (
    matches(text, /hola|buenas|buenos dias|buenas tardes|buenas noches|info|informacion|quiero|lentes|catalogo|modelo/)
  ) {
    return {
      body: `Hola. Vendemos lentes y los enviamos por Shalom a todo el Perú. ${FREE_SHIPPING_LINE} ${priceLine(input)} ¿A qué ciudad te los mando?`,
      sendTrustMedia: false,
    };
  }

  if (text) {
    const missing = missingDataLine(facts);
    const follow =
      hasCompleteSaleData(facts)
        ? alreadyAskedPaymentMethod(outbound)
          ? paymentMethodQuestion(depositAmount(input))
          : buildCloseSummary(facts, input)
        : lead?.paymentStatus === "pendiente_adelanto"
          ? `Si quieres separar el pedido, el adelanto es S/ ${formatSoles(depositAmount(input))}. ${paymentMethodQuestion(depositAmount(input))}`
          : missing ??
            (facts.city
              ? `Seguimos con el envío a ${facts.city}.`
              : "¿A qué ciudad te lo enviamos?");
    return {
      body: `Te leí: «${text.slice(0, 180)}». ${follow} Si tu pregunta es otra, dímela y te respondo sobre eso.`,
      sendTrustMedia: false,
    };
  }

  if (outbound.includes("adelanto") || facts.askedPrice) {
    return {
      body: "Quedo atento. Si quieres avanzar, mándame tu ciudad o el medio de pago del adelanto.",
      sendTrustMedia: false,
    };
  }

  return {
    body: `Hola. Vendemos lentes con envío Shalom a todo el Perú. ${FREE_SHIPPING_LINE} Cuéntame qué modelo buscas y a qué ciudad lo enviamos.`,
    sendTrustMedia: false,
  };
}

export function buildFollowUpReminder(): string {
  return "¿Sigues ahí? Si quieres, te confirmo precio, ciudad de envío o el adelanto para separar los lentes.";
}

export function buildFollowUpOffer(input: {
  flow: SalesFlowKnowledge | null;
  lead: SalesLeadContext | null;
}): string {
  const price = priceLine({
    inboundText: null,
    inboundType: "text",
    history: [],
    contact: { name: null, documentNumber: null, phoneE164: null },
    lead: input.lead,
    flow: input.flow,
  });
  const offerFromFlow = (input.flow?.texts ?? []).find((text) =>
    /lente|oferta|adelanto|shalom|precio/i.test(text),
  );
  const offer =
    offerFromFlow ??
    "Te dejo la oferta: lentes con envío Shalom gratis a todo el Perú.";
  const shipping = /gratis/i.test(offer) ? "" : ` ${FREE_SHIPPING_LINE}`;
  return `${offer}${shipping} ${price} El adelanto habitual es S/ ${formatSoles(input.lead?.depositAmount && input.lead.depositAmount > 0 ? input.lead.depositAmount : DEFAULT_DEPOSIT_SOLES)}. Puedes pagarlo por Yape, BCP o Banco de la Nación. Si te interesa, respóndeme y seguimos.`;
}
