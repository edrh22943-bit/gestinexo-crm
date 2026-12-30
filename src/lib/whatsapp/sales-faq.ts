/**
 * Respuestas a las preguntas frecuentes de venta.
 * El envío por Shalom es gratis a todo el Perú.
 * Los clips del kit 6 en 1 son los del punto 6 de la lista de Dante.
 */

export const KIT_CLIPS_LINE =
  "negro polarizado, amarillo noche, azul espejo, plata espejo y marrón";

export const FREE_SHIPPING_LINE =
  "El envío por Shalom es gratis a todo el Perú.";

const KIT_CONTENTS =
  `El kit incluye 1 estuche, 1 lente principal y 5 clips magnéticos: ${KIT_CLIPS_LINE}, con UV400. ${FREE_SHIPPING_LINE}`;

const KIT_CLIPS_ONLY =
  `El kit 6 en 1 trae la montura principal y 5 clips intercambiables: ${KIT_CLIPS_LINE}, con estuche y UV400.`;

type FaqRule = {
  test: (text: string) => boolean;
  answer: string;
};

function has(text: string, pattern: RegExp): boolean {
  return pattern.test(text);
}

const FAQ_RULES: FaqRule[] = [
  {
    test: (text) => has(text, /medida automatica|medidas automaticas/),
    answer:
      "No existe medida automática. Cuidado con lo que ves en redes: son solo montura.",
  },
  {
    test: (text) =>
      has(text, /graduad/) ||
      has(text, /sistema de clips/) ||
      has(text, /clips? (van|encima|magnet)/),
    answer:
      "Sí. Pones tu medida en la montura principal en tu óptica de confianza. Los 5 clips magnéticos van encima sin afectar tu visión. Tienen ranura y no se mueven.",
  },
  {
    test: (text) =>
      has(text, /clips?/) ||
      has(text, /que (clips|lentes|colores) (trae|incluye|vienen)/),
    answer: KIT_CLIPS_ONLY,
  },
  {
    test: (text) =>
      has(text, /personaliz/) ||
      has(text, /cambiar o personalizar/) ||
      has(text, /se pueden cambiar las lentes/),
    answer: "No, vienen configurados así. Se venden como kit completo.",
  },
  {
    test: (text) =>
      has(text, /por separado|kit completo|forma individual|lentes individuales|solo el kit/),
    answer:
      "Solo se vende el kit completo. No vendemos componentes ni lentes por separado.",
  },
  {
    test: (text) =>
      has(text, /cabezas? grandes?|no apriet|sistema flex|estilo mas ancho|mas anchos?/),
    answer:
      "Sí, tienen sistema flex. Para un estilo más ancho te recomiendo el Aviador 9818.",
  },
  {
    test: (text) => has(text, /ninos?|ninas?|infantil|para nino/),
    answer:
      "El 6 en 1 no tiene tirantes, pero hay modelos para niños y otros estilos. Puedo enviarte el catálogo.",
  },
  {
    test: (text) => has(text, /tiras? (cambiables?|extra)|incluye(n)? tiras|tirantes/),
    answer: "No. Las tiras tienden a perderse y dañan el lente.",
  },
  {
    test: (text) => has(text, /limpiar|limpieza|como limpio/),
    answer: "Límpialos con jabón líquido de manos y agua.",
  },
  {
    test: (text) => has(text, /bifocal/),
    answer:
      "El bifocal va en el lente principal, pero trasladar vidrios existentes es complicado. Hazlo en tu óptica.",
  },
  {
    test: (text) =>
      has(text, /medida de mis lentes|numeros del brazo|donde encuentro la medida|medida actual/),
    answer: "La medida está en los números del brazo de tus lentes actuales.",
  },
  {
    test: (text) =>
      has(text, /perdi (el )?empaque|codigo si perdi|donde esta el codigo/),
    answer: "Si perdiste el empaque, el código está en uno de los brazos.",
  },
  {
    test: (text) =>
      has(text, /como se (realiza el )?cambio|como (se )?cambian|cambio de (lentes|clips)/) ||
      has(text, /de arriba hacia abajo/),
    answer: "El cambio de clips se hace de arriba hacia abajo.",
  },
  {
    test: (text) =>
      has(text, /vienen con medida|son a medida|tienen medida|lentes con medida|a medida/),
    answer: "No, ningún lente viene con medida. Debes ir a tu óptica.",
  },
  {
    test: (text) => has(text, /material|de que estan hechas|acetato/),
    answer:
      "Las monturas son de acetato resistente. La garantía cubre daño durante el transporte por Shalom: se cambia.",
  },
  {
    test: (text) => has(text, /caracteristicas/),
    answer: "Acetato negro, 5 clips magnéticos con ranura, UV400, polarizados.",
  },
  {
    test: (text) =>
      has(text, /color (de )?la montura|montura principal|de que color/),
    answer: "La montura principal es negra.",
  },
  {
    test: (text) => has(text, /imantad/),
    answer: "Sí, todos los modelos son imantados.",
  },
  {
    test: (text) =>
      has(text, /informacion (necesito|para el envio)|que (datos|informacion) (necesito|pido)|datos para el envio|para el envio/),
    answer:
      "Para el envío necesito nombre completo, DNI, celular y agencia Shalom.",
  },
  {
    test: (text) =>
      has(text, /proceso de compra|como (es la |funciona la )?compra|como compro|proceso de (compra y )?entrega/),
    answer:
      "El adelanto es S/ 20 para generar la guía. Enviamos por Shalom con envío gratis a todo el Perú, te mandamos foto de la guía para seguimiento, verificas en agencia, pagas el saldo y te enviamos la clave de retiro de 4 dígitos.",
  },
  {
    test: (text) =>
      has(text, /retraso|en transito|si hay demora/),
    answer:
      "Si Shalom dice en tránsito pero ya pasaron días, ve a la agencia: a veces el inventario no se actualiza. El plazo normal es de 2 a 3 días hábiles.",
  },
  {
    test: (text) =>
      has(text, /cuanto tarda|tiempo de entrega|plazo de entrega|cuantos dias|demora en llegar|cuando llega/),
    answer:
      "El tiempo de entrega es de 2 a 3 días hábiles. De Tacna a Lima, 24 horas. Cusco hace escala en Arequipa.",
  },
  {
    test: (text) =>
      has(text, /desde donde|de donde (envian|realizan)|origen de (los )?envios/),
    answer: "Enviamos desde Tacna.",
  },
  {
    test: (text) =>
      has(text, /verifican el tamano|taman[oa]|codigos del brazo|como (saben|verifican) (el |la )?(tamano|talla)/),
    answer:
      "Para verificar el tamaño te pedimos los códigos del brazo de tus monturas actuales.",
  },
  {
    test: (text) =>
      has(text, /no puedo recoger|recoger (despues|cuando pueda|inmediatamente)|queda guardado/),
    answer:
      "Si no puedes recoger de inmediato, depositas el saldo pendiente, te enviamos la clave y recoges cuando puedas. El pedido queda guardado en la agencia.",
  },
  {
    test: (text) =>
      has(text, /pago final|pagar al recoger|pago al recoger|como funciona el pago final/),
    answer:
      "Al recoger pagas el saldo. El envío por Shalom es gratis a todo el Perú. Después te enviamos la clave de retiro de 4 dígitos.",
  },
  {
    test: (text) =>
      has(text, /agencia (shalom )?mas cercana|encontrar la agencia|ubicacion.*agencia|donde queda (la )?agencia/),
    answer:
      "Si compartes tu ubicación, te ayudamos a encontrar la agencia Shalom más cercana.",
  },
  {
    test: (text) =>
      has(text, /agencia para provincias|selecciona(r)? (la )?agencia|agencia.*provincia/),
    answer:
      "Para provincias validamos en sistema y te pedimos confirmar el nombre exacto o la dirección de la agencia.",
  },
  {
    test: (text) =>
      has(text, /no esta a mi nombre|paquete.*nombre|cambiar el nombre/),
    answer:
      "Si el paquete no está a tu nombre, podemos actualizarlo. Vas con el código de guía y pagas el saldo al recibir.",
  },
  {
    test: (text) => has(text, /descuento|varios modelos|por cantidad|precio por mayor/),
    answer: "Los descuentos por varios modelos se negocian directamente.",
  },
  {
    test: (text) =>
      has(text, /donde estan|ubicados|zona franca|por que (esos|estos) precios|boleta/),
    answer:
      "Estamos en Tacna, zona franca, por eso hay mejores precios. Enviamos con boleta y guía.",
  },
  {
    test: (text) =>
      has(text, /garantizan la calidad|calidad antes|prueban|prueba(n)? cada/),
    answer:
      "Probamos personalmente cada producto antes de ponerlo a la venta.",
  },
  {
    test: (text) => has(text, /cubre la garantia|que cubre.*garantia/),
    answer:
      "La garantía cubre daño por transporte: rotos o aplastados por Shalom. Se cambia.",
  },
  {
    test: (text) => has(text, /garantia/),
    answer:
      "Sí, los lentes 6 en 1 tienen garantía en todos los envíos. Cubre daño durante el transporte por Shalom: se cambia.",
  },
  {
    test: (text) =>
      has(text, /que incluye|incluye el kit|como es el servicio de envio|contenido del kit/),
    answer: KIT_CONTENTS,
  },
  {
    test: (text) =>
      has(text, /envio (es )?gratis|es gratis|flete gratis|el envio es pago|pagan el envio|cuesta el envio|envio tiene costo/),
    answer: FREE_SHIPPING_LINE,
  },
  {
    test: (text) => has(text, /modelo/),
    answer: `El modelo es el kit 6 en 1. ${KIT_CONTENTS}`,
  },
];

export function matchSalesFaq(normalizedText: string): string | null {
  const text = normalizedText.trim();
  if (!text) return null;
  for (const rule of FAQ_RULES) {
    if (rule.test(text)) return rule.answer;
  }
  return null;
}
