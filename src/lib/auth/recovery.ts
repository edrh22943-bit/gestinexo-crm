/**
 * Password-recovery helpers (Supabase Auth).
 * redirectTo must be listed in Dashboard → Authentication → URL Configuration.
 */

export const RECOVER_PASSWORD_PATH = "/recuperar-contrasena";
export const NEW_PASSWORD_PATH = "/nueva-contrasena";
export const AUTH_CALLBACK_PATH = "/auth/callback";

export const PASSWORD_RESET_SENT_MESSAGE =
  "Si el correo está registrado, te enviamos un enlace. Revisa tu bandeja y la carpeta de spam.";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email);
}

export function passwordResetRedirectTo(origin: string): string {
  return `${origin.replace(/\/+$/, "")}${NEW_PASSWORD_PATH}`;
}

/** Only allow in-app recovery landing; never follow an open redirect. */
export function safeRecoveryNextPath(next: string | null | undefined): string {
  if (!next) return NEW_PASSWORD_PATH;
  if (next === NEW_PASSWORD_PATH) return NEW_PASSWORD_PATH;
  return NEW_PASSWORD_PATH;
}

export function validateNewPassword(
  password: string,
  confirm: string,
): string | null {
  if (!password || !confirm) {
    return "Completa la nueva contraseña y la confirmación";
  }
  if (password.length < 8) {
    return "La contraseña debe tener al menos 8 caracteres";
  }
  if (password !== confirm) {
    return "Las contraseñas no coinciden";
  }
  return null;
}

export function recoveryCallbackSearch(params: {
  code?: string;
  tokenHash?: string;
  type?: string;
}): string | null {
  if (!params.code && !params.tokenHash) return null;

  const query = new URLSearchParams();
  query.set("next", NEW_PASSWORD_PATH);
  if (params.code) query.set("code", params.code);
  if (params.tokenHash) query.set("token_hash", params.tokenHash);
  if (params.type) query.set("type", params.type);

  return `${AUTH_CALLBACK_PATH}?${query.toString()}`;
}

function rawMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  return "";
}

export function toUserFacingPasswordResetError(error: unknown): string {
  const raw = rawMessage(error);

  if (
    /fetch failed|failed to fetch|networkerror|econnrefused|enotfound|getaddrinfo|etimedout/i.test(
      raw,
    )
  ) {
    return "No se pudo conectar con el servicio de acceso. Revisa la configuración de Supabase e inténtalo de nuevo.";
  }

  if (/rate limit|only request this after|over_email_send_rate_limit|email rate/i.test(raw)) {
    return "Espera un momento antes de pedir otro enlace. Revisa también tu bandeja y spam.";
  }

  if (/redirect|not allowed/i.test(raw) && /url/i.test(raw)) {
    return "La URL de retorno no está autorizada. En Supabase, añade esta dirección en Authentication → URL Configuration (Redirect URLs).";
  }

  if (/same.?password|should be different/i.test(raw)) {
    return "Elige una contraseña distinta a la actual.";
  }

  if (/session|jwt|not authenticated|auth session missing/i.test(raw)) {
    return "El enlace no es válido o ya expiró. Pide uno nuevo desde recuperar contraseña.";
  }

  if (/weak.?password|password should/i.test(raw)) {
    return "La contraseña no cumple los requisitos. Usa al menos 8 caracteres.";
  }

  if (raw.trim().length > 0 && raw.trim().length < 180) {
    return raw;
  }

  return "No se pudo completar la recuperación. Inténtalo de nuevo.";
}
