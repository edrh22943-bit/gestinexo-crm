/**
 * Server/client env accessors for Supabase.
 * Never expose SUPABASE_SERVICE_ROLE_KEY to the browser.
 */

export type PublicSupabaseEnv = {
  url: string;
  anonKey: string;
};

function requireEnv(name: string, value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return trimmed;
}

function assertSupabaseUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      `Invalid Supabase URL in NEXT_PUBLIC_SUPABASE_URL (must be https://…supabase.co)`,
    );
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      `Invalid Supabase URL in NEXT_PUBLIC_SUPABASE_URL (must be https://…supabase.co)`,
    );
  }
  return url.replace(/\/+$/, "");
}

export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  return {
    url: assertSupabaseUrl(
      requireEnv(
        "NEXT_PUBLIC_SUPABASE_URL",
        process.env.NEXT_PUBLIC_SUPABASE_URL,
      ),
    ),
    anonKey: requireEnv(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  };
}

export function getServiceRoleKey(): string {
  return requireEnv(
    "SUPABASE_SERVICE_ROLE_KEY",
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}
