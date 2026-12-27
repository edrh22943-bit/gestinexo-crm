/**
 * Rutas que Meta y cualquier visitante deben poder abrir sin sesión CRM.
 * El proxy no debe redirigirlas a /login.
 */
export const PUBLIC_LEGAL_PATHS = ["/privacidad", "/eliminacion-datos"] as const;

export function isPublicLegalPath(pathname: string): boolean {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  return (PUBLIC_LEGAL_PATHS as readonly string[]).includes(normalized);
}
