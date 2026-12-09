import Link from "next/link";
import { requireActiveMembership } from "@/lib/auth/membership";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function DashboardPage() {
  const membership = await requireActiveMembership();
  const supabase = await createClient();
  const filter = toTenantFilter(membership);

  const [contactsResult, leadsResult] = await Promise.all([
    supabase
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id),
    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id),
  ]);

  const contactCount = contactsResult.count ?? 0;
  const leadCount = leadsResult.count ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gx-brand">
          Resumen
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-gx-ink">
          Dashboard
        </h1>
        <p className="mt-2 text-sm text-gx-muted">
          {membership.businessName ?? "Tu negocio"}
          {membership.organizationName
            ? ` · ${membership.organizationName}`
            : ""}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/contacts"
          className="gx-panel group relative overflow-hidden p-6 transition hover:border-gx-brand"
        >
          <div
            className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-gx-brand-soft transition group-hover:scale-110"
            aria-hidden
          />
          <p className="relative text-sm font-medium text-gx-muted">
            Total Contactos
          </p>
          <p className="relative mt-3 font-display text-4xl font-semibold text-gx-ink">
            {contactCount}
          </p>
          <p className="relative mt-3 text-sm font-medium text-gx-brand-deep">
            Ver contactos →
          </p>
        </Link>
        <Link
          href="/leads"
          className="gx-panel group relative overflow-hidden p-6 transition hover:border-gx-brand"
        >
          <div
            className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#f6e7d4] transition group-hover:scale-110"
            aria-hidden
          />
          <p className="relative text-sm font-medium text-gx-muted">
            Total Oportunidades
          </p>
          <p className="relative mt-3 font-display text-4xl font-semibold text-gx-ink">
            {leadCount}
          </p>
          <p className="relative mt-3 text-sm font-medium text-gx-brand-deep">
            Ver oportunidades →
          </p>
        </Link>
      </div>
    </div>
  );
}
