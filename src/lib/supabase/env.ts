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

/** Canonical hosted project for this CRM (single source of truth). */
export const KNOWN_SUPABASE_PROJECT_REF = "zmjszyfxitcdoxdmvtwh";

export const KNOWN_SUPABASE_URL =
  `https://${KNOWN_SUPABASE_PROJECT_REF}.supabase.co` as const;

/** Hosted project refs on *.supabase.co are 20 lowercase alphanumeric chars. */
const HOSTED_REF_RE = /^[a-z0-9]{20}$/;

/**
 * Typos Dante has hit (and close variants). All are wrong even when length is 20.
 * Ending letters are usually `vtwh`, not `vthw`.
 */
const KNOWN_TYPO_REFS = new Set([
  "zmjszyfxitcdoxdmvthw", // vthw swap
  "zmjszyfxcdoxdmvtwh", // missing i in …itcdox…
  "zmjszyfxitcdoxdmvtwtwh", // vtwtwh
  "zmjszyfxitcdoxdmvtwth",
  "zmjszyfxitcdoxdmtwh",
  "zmjszyfxitcdoxdmvtwhh",
]);

const PUBLISHABLE_RE = /^sb_publishable_/;
const SECRET_RE = /^sb_secret_/;
const LEGACY_JWT_RE = /^eyJ/;

const TIP_ENDING =
  "Las letras finales del ref suelen ser vtwh (no vthw). Copia el Project URL del dashboard o usa scripts/write-env.ps1 / write-env.sh.";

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

/** Side-by-side copy: what you have vs the typical expected URL. */
export function formatSupabaseUrlMismatch(
  gotRefOrHost: string,
  reason: string,
): string {
  const gotUrl = gotRefOrHost.includes(".")
    ? `https://${gotRefOrHost.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`
    : `https://${gotRefOrHost}.supabase.co`;
  return (
    `${reason} ` +
    `Tienes ${gotUrl} / esperado típico ${KNOWN_SUPABASE_URL}. ${TIP_ENDING}`
  );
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

export function isKnownTypoProjectRef(projectRef: string): boolean {
  const ref = projectRef.toLowerCase();
  if (KNOWN_TYPO_REFS.has(ref)) return true;
  // Heuristic: same length as known but last 4 chars swapped (vthw ↔ vtwh).
  if (
    ref.length === KNOWN_SUPABASE_PROJECT_REF.length &&
    ref.slice(0, -4) === KNOWN_SUPABASE_PROJECT_REF.slice(0, -4) &&
    ref !== KNOWN_SUPABASE_PROJECT_REF
  ) {
    return true;
  }
  return false;
}

export function assertSupabaseUrl(url: string): {
  url: string;
  projectRef: string | null;
} {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error(
      formatSupabaseUrlMismatch(
        url.trim() || "(vacío)",
        "Invalid Supabase URL in NEXT_PUBLIC_SUPABASE_URL (must be https://<ref>.supabase.co).",
      ),
    );
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      formatSupabaseUrlMismatch(
        parsed.hostname || url,
        "Invalid Supabase URL in NEXT_PUBLIC_SUPABASE_URL (must be https://<ref>.supabase.co).",
      ),
    );
  }

  const normalized = url.trim().replace(/\/+$/, "");
  const host = parsed.hostname.toLowerCase();
  const projectRef = parseSupabaseProjectRef(normalized);

  if (host.endsWith(".supabase.co")) {
    if (!projectRef) {
      throw new Error(
        formatSupabaseUrlMismatch(
          host,
          `Invalid Supabase URL host "${host}". Expected https://<project-ref>.supabase.co.`,
        ),
      );
    }

    if (!HOSTED_REF_RE.test(projectRef)) {
      throw new Error(
        formatSupabaseUrlMismatch(
          projectRef,
          `Suspicious Supabase project ref "${projectRef}" (length ${projectRef.length}; hosted refs are usually 20 characters [a-z0-9]).`,
        ),
      );
    }

    if (isKnownTypoProjectRef(projectRef)) {
      throw new Error(
        formatSupabaseUrlMismatch(
          projectRef,
          `Typo known in Supabase project ref "${projectRef}".`,
        ),
      );
    }

    // Canonical project for this CRM — catch any other 20-char typo with clear guidance.
    if (projectRef !== KNOWN_SUPABASE_PROJECT_REF) {
      throw new Error(
        formatSupabaseUrlMismatch(
          projectRef,
          `NEXT_PUBLIC_SUPABASE_URL ref "${projectRef}" does not match KNOWN_SUPABASE_PROJECT_REF="${KNOWN_SUPABASE_PROJECT_REF}".`,
        ),
      );
    }
  }

  const expectedRef = process.env.SUPABASE_PROJECT_REF?.trim().toLowerCase();
  if (expectedRef && projectRef && expectedRef !== projectRef) {
    throw new Error(
      formatSupabaseUrlMismatch(
        projectRef,
        `NEXT_PUBLIC_SUPABASE_URL ref "${projectRef}" does not match SUPABASE_PROJECT_REF="${expectedRef}".`,
      ),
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
