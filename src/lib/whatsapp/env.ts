/**
 * WhatsApp Cloud API env — server-only. Never send these values to the browser.
 */

export type WhatsAppEnv = {
  appSecret: string | null;
  accessToken: string | null;
  verifyToken: string | null;
  phoneNumberId: string | null;
};

function readOptional(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

export function getWhatsAppEnv(): WhatsAppEnv {
  return {
    appSecret: readOptional("WHATSAPP_APP_SECRET"),
    accessToken: readOptional("WHATSAPP_ACCESS_TOKEN"),
    verifyToken: readOptional("WHATSAPP_VERIFY_TOKEN"),
    phoneNumberId: readOptional("WHATSAPP_PHONE_NUMBER_ID"),
  };
}

export type WhatsAppEnvFlags = {
  appSecretConfigured: boolean;
  accessTokenConfigured: boolean;
  verifyTokenConfigured: boolean;
  phoneNumberIdConfigured: boolean;
};

/** Boolean flags only — never include secret values. */
export function getWhatsAppEnvFlags(
  env: WhatsAppEnv = getWhatsAppEnv(),
): WhatsAppEnvFlags {
  return {
    appSecretConfigured: Boolean(env.appSecret),
    accessTokenConfigured: Boolean(env.accessToken),
    verifyTokenConfigured: Boolean(env.verifyToken),
    phoneNumberIdConfigured: Boolean(env.phoneNumberId),
  };
}

export function canSendWhatsAppText(env: WhatsAppEnv = getWhatsAppEnv()): boolean {
  return Boolean(env.accessToken && env.phoneNumberId);
}
