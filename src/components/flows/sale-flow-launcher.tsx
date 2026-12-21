import Link from "next/link";

export type SaleFlowOption = {
  id: string;
  name: string;
  stepCount: number;
};

export function SaleFlowLauncher({
  flows,
  query,
  schemaMissing,
}: {
  flows: SaleFlowOption[];
  query: { leadId?: string; contactId?: string };
  schemaMissing?: boolean;
}) {
  const params = new URLSearchParams();
  if (query.leadId) params.set("leadId", query.leadId);
  if (query.contactId) params.set("contactId", query.contactId);
  const suffix = params.toString() ? `?${params.toString()}` : "";

  return (
    <section className="gx-panel overflow-hidden">
      <div className="border-b border-gx-line px-4 py-3 sm:px-5">
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Flujos de mensajes
        </h2>
        <p className="mt-0.5 text-sm text-gx-muted">
          Abre un flujo y recorre los pasos para copiar el texto y adjuntar
          imagen o video en WhatsApp.
        </p>
      </div>

      {schemaMissing ? (
        <p className="px-4 py-6 text-sm text-gx-muted sm:px-5">
          Los flujos aún no están disponibles: falta aplicar la migración en la
          base de datos.
        </p>
      ) : flows.length === 0 ? (
        <div className="flex flex-col items-start gap-3 px-4 py-6 sm:px-5">
          <p className="text-sm text-gx-muted">
            Todavía no hay flujos. Créalos en el menú Flujos.
          </p>
          <Link href="/flows" className="gx-btn-primary">
            Ir a Flujos
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-gx-line">
          {flows.map((flow) => (
            <li
              key={flow.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
            >
              <div>
                <p className="font-medium text-gx-ink">{flow.name}</p>
                <p className="text-xs text-gx-muted">
                  {flow.stepCount} {flow.stepCount === 1 ? "paso" : "pasos"}
                </p>
              </div>
              <Link
                href={`/flows/${flow.id}/usar${suffix}`}
                className="gx-btn-primary px-3 py-1.5 text-xs"
              >
                Usar flujo
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
