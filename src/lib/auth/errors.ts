/**
 * Maps raw Auth / network / env errors to actionable Spanish copy for the UI.
 * Keeps technical noise (e.g. undici "fetch failed") out of the form alert.
 */

const NETWORK_RE =
  /fetch failed|failed to fetch|networkerror|econnrefused|enotfound|getaddrinfo|etimedout|certificate|ssl|undici/i;

const MISSING_ENV_RE = /missing required environment variable:\s*([A-Z0-9_]+)/i;

const INVALID_URL_RE = /invalid supabase url|invalid url/i;

export function toUserFacingAuthError(error: unknown): string {
  const raw =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : error &&
            typeof error === "object" &&
            "message" in error &&
            typeof (error as { message: unknown }).message === "string"
          ? (error as { message: string }).message
          : "Error desconocido";

  const missing = raw.match(MISSING_ENV_RE);
  if (missing?.[1]) {
    return `Falta la variable de entorno ${missing[1]}. Cópiala en .env.local desde .env.example y reinicia npm run dev.`;
  }

  if (NETWORK_RE.test(raw) || INVALID_URL_RE.test(raw)) {
    return "No se pudo conectar con Supabase. Revisa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local (sin espacios ni comillas), reinicia npm run dev y confirma en el dashboard que el proyecto esté Active.";
  }

  if (/invalid api key|invalid jwt|jwt/i.test(raw)) {
    return "La clave de Supabase no es válida. Copia de nuevo la anon key (y service role en el servidor) desde Project Settings → API.";
  }

  if (/email.*confirm|confirm.*email|signup requires a valid password/i.test(raw)) {
    return raw;
  }

  // Prefer short, already-Spanish or Auth API messages; otherwise keep raw if useful.
  if (raw.trim().length > 0 && raw.trim().length < 280) {
    return raw;
  }

  return "No se pudo completar el registro. Revisa la configuración de Supabase e inténtalo de nuevo.";
}
