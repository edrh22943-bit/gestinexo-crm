import { LUSOFI_DESTINATION_AGENCIES } from "./destination-agencies";

const STOP_WORDS = new Set([
  "SHALOM",
  "AGENCIA",
  "AV",
  "AVENIDA",
  "JR",
  "JIRON",
  "CALLE",
  "DE",
  "DEL",
  "LA",
  "EL",
  "LOS",
  "LAS",
  "EN",
  "Y",
  "CON",
  "CO",
  "SEDE",
]);

export function agencyKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokensOf(value: string): string[] {
  const key = agencyKey(value);
  return key ? key.split(" ") : [];
}

function withoutCity(written: string, city?: string | null): string {
  const cityTokens = new Set(tokensOf(city ?? ""));
  if (cityTokens.size === 0) return agencyKey(written);
  return tokensOf(written)
    .filter((token) => !cityTokens.has(token))
    .join(" ");
}

function distinctiveTokens(tokens: string[]): string[] {
  return tokens.filter(
    (token) => !STOP_WORDS.has(token) && !/^\d+$/.test(token) && token.length >= 3,
  );
}

function officialHasTokens(officialTokens: Set<string>, needed: string[]): boolean {
  return needed.every((token) => officialTokens.has(token));
}

/**
 * Devuelve el nombre exacto de la lista de LUSOFI cuando hay una sola coincidencia clara.
 * Si hay varias o ninguna, devuelve null para que el CRM vuelva a pedir la agencia.
 */
export function resolveLusofiAgency(
  written: string | null | undefined,
  city?: string | null,
): string | null {
  if (!written?.trim()) return null;
  const rawKey = agencyKey(written);
  const exactRaw = LUSOFI_DESTINATION_AGENCIES.find(
    (name) => agencyKey(name) === rawKey,
  );
  if (exactRaw) return exactRaw;

  const key = withoutCity(written, city);
  if (!key) return null;

  const exact = LUSOFI_DESTINATION_AGENCIES.find((name) => agencyKey(name) === key);
  if (exact) return exact;

  const writtenTokens = key.split(" ").filter(Boolean);
  const writtenNumbers = writtenTokens.filter((token) => /^\d+$/.test(token));
  const distinctive = distinctiveTokens(writtenTokens);
  if (distinctive.length === 0) return null;

  const candidates = LUSOFI_DESTINATION_AGENCIES.filter((name) => {
    const officialTokens = new Set(tokensOf(name));
    if (!officialHasTokens(officialTokens, distinctive)) return false;
    if (writtenNumbers.some((number) => !officialTokens.has(number))) return false;
    return true;
  });
  const unique = [...new Set(candidates)];
  if (unique.length === 1) return unique[0] ?? null;
  if (unique.length === 0) return null;

  const cityKey = agencyKey(city ?? "");
  if (cityKey) {
    const cityHits = unique.filter((name) => agencyKey(name).includes(cityKey));
    if (cityHits.length === 1) return cityHits[0] ?? null;
  }
  return null;
}
