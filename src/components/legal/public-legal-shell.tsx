import Link from "next/link";

const legalLinks = [
  { href: "/privacidad", label: "Privacidad" },
  { href: "/eliminacion-datos", label: "Eliminación de datos" },
] as const;

export function PublicLegalShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="gx-auth-mesh min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8">
          <p className="font-display text-4xl font-semibold tracking-tight text-gx-ink sm:text-5xl">
            Gestinexo
          </p>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.22em] text-gx-brand">
            CRM comercial
          </p>
          <nav
            className="mt-6 flex flex-wrap gap-2"
            aria-label="Páginas públicas"
          >
            {legalLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="gx-btn-secondary px-3 py-1.5 text-xs"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </header>

        <article className="gx-panel p-6 shadow-[0_18px_40px_-28px_rgba(11,46,51,0.45)] sm:p-8">
          <h1 className="font-display text-2xl font-semibold text-gx-ink sm:text-3xl">
            {title}
          </h1>
          <div className="mt-6 space-y-6 text-sm leading-7 text-gx-ink sm:text-base">
            {children}
          </div>
        </article>

        <p className="mt-6 text-center text-xs text-gx-muted">
          Estas páginas son públicas. No hace falta iniciar sesión.
        </p>
      </div>
    </div>
  );
}
