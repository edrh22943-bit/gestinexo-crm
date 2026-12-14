import Link from "next/link";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { coerceLeadAmount, formatMoneyPEN } from "@/lib/leads/amount";
import { computePipelineMetrics } from "@/lib/pipeline/stages";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function DashboardPage() {
  const membership = await requireActiveMembership();
  const supabase = await createClient();
  const filter = toTenantFilter(membership);

  const [contactsResult, leadsResult, stagesResult] = await Promise.all([
    supabase
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id),
    supabase
      .from("leads")
      .select("stage_id, amount")
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id),
    supabase
      .from("pipeline_stages")
      .select("id, name")
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id),
  ]);

  const contactCount = contactsResult.count ?? 0;
  const metrics = computePipelineMetrics(
    leadsResult.data ?? [],
    stagesResult.data ?? [],
    coerceLeadAmount,
  );

  const loadError =
    contactsResult.error || leadsResult.error || stagesResult.error;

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

      {loadError ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {toUserFacingCrmError(loadError, "pipeline")}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Link
          href="/contacts"
          className="gx-panel group relative overflow-hidden p-6 transition hover:border-gx-brand"
        >
          <div
            className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-gx-brand-soft transition group-hover:scale-110"
            aria-hidden
          />
          <p className="relative text-sm font-medium text-gx-muted">
            Contactos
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
            Oportunidades abiertas
          </p>
          <p className="relative mt-3 font-display text-4xl font-semibold text-gx-ink">
            {metrics.openLeadCount}
          </p>
          <p className="relative mt-2 text-xs text-gx-muted">
            {metrics.totalLeadCount} en total (excluye Entregado/Ganado/Perdido)
          </p>
          <p className="relative mt-2 text-sm font-medium text-gx-brand-deep">
            Ver oportunidades →
          </p>
        </Link>

        <Link
          href="/pipeline"
          className="gx-panel group relative overflow-hidden p-6 transition hover:border-gx-brand sm:col-span-2 xl:col-span-1"
        >
          <div
            className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#e7f0f8] transition group-hover:scale-110"
            aria-hidden
          />
          <p className="relative text-sm font-medium text-gx-muted">
            Monto en pipeline
          </p>
          <p className="relative mt-3 font-display text-3xl font-semibold text-gx-ink sm:text-4xl">
            {formatMoneyPEN(metrics.pipelineAmount)}
          </p>
          <p className="relative mt-3 text-sm font-medium text-gx-brand-deep">
            Abrir embudo →
          </p>
        </Link>
      </div>

      {contactCount === 0 && metrics.totalLeadCount === 0 ? (
        <div className="gx-panel flex flex-col items-start gap-3 p-6">
          <p className="text-sm text-gx-muted">
            Empieza creando un contacto y luego una oportunidad para ver el
            embudo en acción.
          </p>
          <Link href="/contacts" className="gx-btn-primary">
            Crear primer contacto
          </Link>
        </div>
      ) : null}
    </div>
  );
}
