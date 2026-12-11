/**
 * Server/client env accessors for Supabase.
 * Never expose secret / service_role keys to the browser.
 *
 * Accepts legacy JWT keys (anon / service_role) and new-format keys
 * (`sb_publishable_…` / `sb_secret_…`) via the same env var names, plus
 * optional aliases from the current Supabase docs.
 */

export type PublicSupabaseEnv = {
  url: string;
  anonKey: string;
  projectRef: string | null;
};

/** Hosted project refs on *.supabase.co are 20 lowercase alphanumeric chars. */
const HOSTED_REF_RE = /^[a-z0-9]{20}$/;

const PUBLISHABLE_RE = /^sb_publishable_/;
const SECRET_RE = /^sb_secret_/;
const LEGACY_JWT_RE = /^eyJ/;

function requireEnv(name: string, value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return trimmed;
}

function firstDefined(
  ...candidates: Array<{ name: string; value: string | undefined }>
): { name: string; value: string } {
  for (const candidate of candidates) {
    const trimmed = candidate.value?.trim();
    if (trimmed) {
      return { name: candidate.name, value: trimmed };
    }
  }
  const names = candidates.map((c) => c.name).join(" or ");
  throw new Error(`Missing required environment variable: ${names}`);
}

export function parseSupabaseProjectRef(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const hosted = host.match(/^([a-z0-9]+)\.supabase\.co$/);
  if (hosted?.[1]) return hosted[1];
  return null;
}

export function assertSupabaseUrl(url: string): {
  url: string;
  projectRef: string | null;
} {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      `Invalid Supabase URL in NEXT_PUBLIC_SUPABASE_URL (must be https://<ref>.supabase.co). Example: https://zmjszyfxitcdoxdmvtwh.supabase.co`,
    );
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      `Invalid Supabase URL in NEXT_PUBLIC_SUPABASE_URL (must be https://<ref>.supabase.co). Example: https://zmjszyfxitcdoxdmvtwh.supabase.co`,
    );
  }

  const normalized = url.replace(/\/+$/, "");
  const host = parsed.hostname.toLowerCase();
  const projectRef = parseSupabaseProjectRef(normalized);

  if (host.endsWith(".supabase.co")) {
    if (!projectRef) {
      throw new Error(
        `Invalid Supabase URL host "${host}". Expected https://<project-ref>.supabase.co (copy Project URL from the dashboard; a typo in the ref causes DNS/fetch failed).`,
      );
    }
    if (!HOSTED_REF_RE.test(projectRef)) {
      throw new Error(
        `Suspicious Supabase project ref "${projectRef}" (length ${projectRef.length}). Hosted refs are usually 20 characters. Check for a typo — e.g. missing letters vs the dashboard Project URL (example ref zmjszyfxitcdoxdmvtwh).`,
      );
    }
  }

  const expectedRef = process.env.SUPABASE_PROJECT_REF?.trim().toLowerCase();
  if (expectedRef && projectRef && expectedRef !== projectRef) {
    throw new Error(
      `NEXT_PUBLIC_SUPABASE_URL ref "${projectRef}" does not match SUPABASE_PROJECT_REF="${expectedRef}". Fix the URL (common typo) or the expected ref.`,
    );
  }

  return { url: normalized, projectRef };
}

export function assertPublicApiKey(key: string, sourceName: string): string {
  if (PUBLISHABLE_RE.test(key) || LEGACY_JWT_RE.test(key)) {
    return key;
  }
  if (SECRET_RE.test(key)) {
    throw new Error(
      `${sourceName} looks like a secret key (sb_secret_…). Use the publishable/anon key in NEXT_PUBLIC_* only; keep secrets server-side.`,
    );
  }
  // Allow other values (tests / future formats); SDK sends apikey header as-is.
  return key;
}

export function assertSecretApiKey(key: string, sourceName: string): string {
  if (SECRET_RE.test(key) || LEGACY_JWT_RE.test(key)) {
    return key;
  }
  if (PUBLISHABLE_RE.test(key)) {
    throw new Error(
      `${sourceName} looks like a publishable key (sb_publishable_…). Bootstrap needs the secret/service_role key server-side.`,
    );
  }
  return key;
}

/**
 * Best-effort DNS/reachability hint for register/login. Never throws network
 * failures as hard blockers beyond a clear Error the UI can map.
 */
export async function assertSupabaseUrlReachable(url: string): Promise<void> {
  const { url: normalized, projectRef } = assertSupabaseUrl(url);
  const host = new URL(normalized).hostname;

  try {
    const dns = await import("node:dns/promises");
    await dns.lookup(host);
  } catch (e) {
    const code =
      e && typeof e === "object" && "code" in e
        ? String((e as { code: unknown }).code)
        : "";
    throw new Error(
      `DNS failed for ${host}${projectRef ? ` (ref ${projectRef})` : ""}${code ? ` [${code}]` : ""}. Open the Project URL in a browser and fix typos in NEXT_PUBLIC_SUPABASE_URL (example https://zmjszyfxitcdoxdmvtwh.supabase.co).`,
    );
  }
}

export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  const { url, projectRef } = assertSupabaseUrl(
    requireEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
  );

  const publicKey = firstDefined(
    {
      name: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      value: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    },
    {
      name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      value: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
  );

  return {
    url,
    projectRef,
    anonKey: assertPublicApiKey(publicKey.value, publicKey.name),
  };
}

export function getServiceRoleKey(): string {
  const secret = firstDefined(
    {
      name: "SUPABASE_SERVICE_ROLE_KEY",
      value: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    {
      name: "SUPABASE_SECRET_KEY",
      value: process.env.SUPABASE_SECRET_KEY,
    },
  );
  return assertSecretApiKey(secret.value, secret.name);
}
