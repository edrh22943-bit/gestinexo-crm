/**
 * Maps raw Auth / network / env / bootstrap errors to actionable Spanish copy.
 * Keeps technical noise (e.g. undici "fetch failed") out of the form alert.
 */

export type RegisterErrorPhase = "auth" | "bootstrap" | "env";

const NETWORK_RE =
  /fetch failed|failed to fetch|networkerror|econnrefused|enotfound|getaddrinfo|etimedout|certificate|ssl|undici/i;

const MISSING_ENV_RE = /missing required environment variable:\s*([A-Z0-9_]+)/i;

const INVALID_URL_RE = /invalid supabase url|invalid url/i;

const RLS_RE =
  /row-level security|rls|violates row-level security|permission denied|forbidden for role/i;

const MISSING_RPC_RE =
  /bootstrap_new_tenant|could not find the function|schema cache|PGRST202/i;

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
  return "Error desconocido";
}

export function toUserFacingAuthError(error: unknown): string {
  return formatRegisterError("auth", error);
}

export function formatRegisterError(
  phase: RegisterErrorPhase,
  error: unknown,
): string {
  const raw = rawMessage(error);
  const prefix =
    phase === "bootstrap"
      ? "Bootstrap"
      : phase === "env"
        ? "Configuración"
        : "Auth";

  const missing = raw.match(MISSING_ENV_RE);
  if (missing?.[1]) {
    return `${prefix}: falta la variable ${missing[1]} en .env.local. Cópiala desde .env.example (service role solo en servidor) y reinicia npm run dev.`;
  }

  // Hard config only (ref length / typo / known-ref mismatch). Never paint DNS lookup as Configuración.
  if (
    /Suspicious Supabase project ref|Typo known|KNOWN_SUPABASE_PROJECT_REF|does not match SUPABASE_PROJECT_REF|esperado típico|vtwh \(no vthw\)/i.test(
      raw,
    )
  ) {
    return `Configuración: ${raw}`;
  }

  // Legacy hard preflight copy ("DNS failed… [ENOTFOUND]") or soft leftovers → Auth guidance.
  if (/DNS failed|DNS lookup soft-failed|dns\.lookup/i.test(raw)) {
    return "Auth: no se pudo conectar con Supabase. Revisa NEXT_PUBLIC_SUPABASE_URL (ref de 20 caracteres, sin typos) y la publishable/anon key en .env.local; en Windows usa scripts/write-env.ps1. Reinicia npm run dev.";
  }

  if (NETWORK_RE.test(raw) || INVALID_URL_RE.test(raw)) {
    if (phase === "bootstrap") {
      return "Bootstrap: no se pudo llamar a la API REST/RPC de Supabase (mismo host que Auth). Revisa SUPABASE_SERVICE_ROLE_KEY o SUPABASE_SECRET_KEY (sb_secret_…), reinicia npm run dev y confirma que la migración bootstrap_new_tenant esté aplicada.";
    }
    return "Auth: no se pudo conectar con Supabase. Revisa NEXT_PUBLIC_SUPABASE_URL (ref de 20 caracteres, sin typos) y la publishable/anon key en .env.local; en Windows usa scripts/write-env.ps1. Reinicia npm run dev.";
  }

  if (/invalid api key|invalid jwt/i.test(raw)) {
    return `${prefix}: clave de Supabase inválida. Usa sb_publishable_… (o anon JWT) en NEXT_PUBLIC_* y sb_secret_… (o service_role JWT) solo en servidor.`;
  }

  if (/looks like a secret key|looks like a publishable key/i.test(raw)) {
    return `Configuración: ${raw}`;
  }

  if (MISSING_RPC_RE.test(raw) && phase === "bootstrap") {
    return "Bootstrap: falta la función SQL bootstrap_new_tenant. Aplica la migración supabase/migrations/20261209070000_bootstrap_new_tenant.sql en tu proyecto (Dante debe autorizar el apply remoto).";
  }

  if (RLS_RE.test(raw)) {
    return `${prefix}: bloqueado por permisos/RLS. El alta inicial debe usar service role (server-only) o la RPC bootstrap_new_tenant; no desactives RLS.`;
  }

  if (/user already registered|already been registered/i.test(raw)) {
    return "Auth: ese email ya está registrado. Si el alta quedó a medias, inicia sesión tras confirmar el email, o usa otro email. El bootstrap es idempotente si la membresía ya existe.";
  }

  if (/email not confirmed|email_not_confirmed/i.test(raw)) {
    return "Auth: confirma tu email antes de entrar. Revisa la bandeja (y spam) o el proveedor Email en Authentication → Providers.";
  }

  if (raw.trim().length > 0 && raw.trim().length < 280) {
    return `${prefix}: ${raw}`;
  }

  return `${prefix}: no se pudo completar la operación. Revisa Auth, service role y que las migraciones estén aplicadas.`;
}
