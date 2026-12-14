/**
 * Plantilla de embudo Yape / WhatsApp (lentes).
 * Coincide con `yape_default_stage_names()` en la migración SQL.
 */
export const YAPE_DEFAULT_STAGE_NAMES = [
  "Lead",
  "Adelanto pendiente",
  "Adelanto OK",
  "Enviado Shalom",
  "Saldo pendiente",
  "Entregado",
] as const;

export type YapeStageName = (typeof YAPE_DEFAULT_STAGE_NAMES)[number];
