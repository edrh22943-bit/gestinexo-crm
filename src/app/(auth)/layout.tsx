import Link from "next/link";

export const instant = false;

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="gx-auth-mesh min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12 sm:max-w-lg">
        <div className="mb-8 text-center">
          <Link href="/login" className="inline-block">
            <p className="font-display text-4xl font-semibold tracking-tight text-gx-ink sm:text-5xl">
              Gestinexo
            </p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-[0.22em] text-gx-brand">
              CRM comercial
            </p>
          </Link>
          <p className="mt-4 text-sm text-gx-muted">
            Gestión comercial multiempresa, lista para tu día a día.
          </p>
        </div>
        <div className="gx-panel p-6 shadow-[0_18px_40px_-28px_rgba(11,46,51,0.45)] sm:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}
