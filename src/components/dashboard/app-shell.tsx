"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SignOutButton } from "./sign-out-button";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: "▣" },
  { href: "/contacts", label: "Contactos", icon: "◎" },
  { href: "/leads", label: "Oportunidades", icon: "◇" },
  { href: "/pipeline", label: "Embudo", icon: "▤" },
  { href: "/flows", label: "Flujos", icon: "☰" },
  { href: "/pagos", label: "Datos de pago", icon: "S/" },
  { href: "/whatsapp", label: "WhatsApp", icon: "◌" },
] as const;

function NavLinks({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1" aria-label="Principal">
      {links.map((link) => {
        const active =
          pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              active
                ? "bg-gx-brand text-white shadow-sm"
                : "text-gx-ink/80 hover:bg-gx-brand-soft hover:text-gx-ink"
            }`}
          >
            <span className="w-4 text-center opacity-80" aria-hidden>
              {link.icon}
            </span>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({
  businessName,
  userLabel,
  children,
}: {
  businessName: string;
  userLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const open = menuPath === pathname;

  return (
    <div className="min-h-screen bg-gx-surface lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-gx-line bg-gx-panel lg:flex">
        <div className="border-b border-gx-line px-5 py-6">
          <Link href="/dashboard" className="block">
            <p className="font-display text-2xl font-semibold tracking-tight text-gx-ink">
              Gestinexo
            </p>
            <p className="mt-0.5 text-xs font-medium uppercase tracking-[0.16em] text-gx-brand">
              CRM
            </p>
          </Link>
        </div>
        <div className="flex flex-1 flex-col gap-6 px-3 py-5">
          <NavLinks />
          <div className="mt-auto rounded-xl border border-gx-line bg-gx-surface/80 p-3">
            <p className="truncate text-sm font-semibold text-gx-ink">
              {businessName}
            </p>
            <p className="mt-0.5 truncate text-xs text-gx-muted">{userLabel}</p>
            <div className="mt-3">
              <SignOutButton />
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-gx-line bg-gx-panel/95 px-4 py-3 backdrop-blur lg:hidden">
          <button
            type="button"
            className="gx-btn-secondary px-3 py-2"
            aria-expanded={open}
            aria-controls="mobile-sidebar"
            onClick={() =>
              setMenuPath((current) => (current === pathname ? null : pathname))
            }
          >
            Menú
          </button>
          <Link href="/dashboard" className="text-center">
            <span className="font-display text-lg font-semibold text-gx-ink">
              Gestinexo
            </span>
          </Link>
          <SignOutButton />
        </header>

        {open ? (
          <div
            className="fixed inset-0 z-30 bg-gx-ink/40 lg:hidden"
            onClick={() => setMenuPath(null)}
            aria-hidden
          />
        ) : null}

        <aside
          id="mobile-sidebar"
          className={`fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col border-r border-gx-line bg-gx-panel transition-transform duration-200 lg:hidden ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-gx-line px-4 py-4">
            <div>
              <p className="font-display text-xl font-semibold text-gx-ink">
                Gestinexo
              </p>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-gx-brand">
                CRM
              </p>
            </div>
            <button
              type="button"
              className="gx-btn-secondary px-3 py-1.5 text-xs"
              onClick={() => setMenuPath(null)}
            >
              Cerrar
            </button>
          </div>
          <div className="flex flex-1 flex-col gap-6 px-3 py-4">
            <NavLinks onNavigate={() => setMenuPath(null)} />
            <div className="mt-auto rounded-xl border border-gx-line bg-gx-surface p-3">
              <p className="truncate text-sm font-semibold text-gx-ink">
                {businessName}
              </p>
              <p className="mt-0.5 truncate text-xs text-gx-muted">{userLabel}</p>
            </div>
          </div>
        </aside>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
