"use client";

import { useActionState } from "react";
import {
  enqueueShalomShipmentAction,
  updateLeadShalomFieldsAction,
  type LeadActionState,
} from "@/app/(dashboard)/leads/actions";
import {
  SHALOM_PLACEHOLDER_DESTINATION,
  SHALOM_PLACEHOLDER_ORIGIN,
  canEnqueueShalomShipment,
  formatShalomJobStatus,
} from "@/lib/shalom/payload";
import type {
  PaymentStatus,
  ShalomBrowserJobRow,
} from "@/types/database";

const initial: LeadActionState = {};

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-PE", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Lima",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function LeadShalomPanel({
  leadId,
  paymentStatus,
  stageName,
  shalomGuide,
  shalomKey,
  shalomTracking,
  contactDocumentNumber,
  latestJob,
}: {
  leadId: string;
  paymentStatus: PaymentStatus | string | null;
  stageName: string;
  shalomGuide: string | null;
  shalomKey: string | null;
  shalomTracking: string | null;
  /** DNI/documento del contacto; prellena el campo (override permitido). */
  contactDocumentNumber: string | null;
  latestJob: ShalomBrowserJobRow | null;
}) {
  const [enqueueState, enqueueAction, enqueuePending] = useActionState(
    enqueueShalomShipmentAction,
    initial,
  );
  const [saveState, saveAction, savePending] = useActionState(
    updateLeadShalomFieldsAction,
    initial,
  );

  const eligibility = canEnqueueShalomShipment({
    paymentStatus,
    stageName,
  });
  const busyJob =
    latestJob?.status === "PENDING" || latestJob?.status === "CLAIMED";
  const enqueueBlocked = !eligibility.ok || busyJob || enqueuePending;

  let enqueueButtonLabel = "Encolar envío Shalom";
  if (enqueuePending) {
    enqueueButtonLabel = "Encolando…";
  } else if (busyJob) {
    enqueueButtonLabel = "Job en curso…";
  } else if (!eligibility.ok) {
    enqueueButtonLabel = "Requiere Adelanto OK";
  }

  return (
    <section
      id="envio-shalom"
      className="gx-panel flex scroll-mt-6 flex-col gap-5 p-5 sm:p-6"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
          Envío Shalom
        </p>
        <h2 className="mt-1 font-display text-xl font-semibold text-gx-ink">
          Encolar envío Shalom
        </h2>
        <p className="mt-1 text-sm text-gx-muted">
          Este panel siempre está visible. Encola un job CREATE_SHIPMENT; el
          worker (gestinexo-shalom-worker) lo reclama desde Supabase.
        </p>
      </div>

      {!eligibility.ok ? (
        <p
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
          role="status"
        >
          {eligibility.reason}
        </p>
      ) : null}

      <div className="rounded-lg border border-gx-line/80 bg-gx-surface/40 p-4">
        <h3 className="text-sm font-semibold text-gx-ink">Estado del job</h3>
        {latestJob ? (
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-gx-muted">
                Estado
              </dt>
              <dd className="mt-0.5 font-medium text-gx-ink">
                {formatShalomJobStatus(latestJob.status)}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gx-muted">
                Tipo
              </dt>
              <dd className="mt-0.5 text-gx-ink">{latestJob.job_type}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gx-muted">
                Creado
              </dt>
              <dd className="mt-0.5 text-gx-ink">
                {formatWhen(latestJob.created_at)}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gx-muted">
                Completado
              </dt>
              <dd className="mt-0.5 text-gx-ink">
                {formatWhen(latestJob.completed_at)}
              </dd>
            </div>
            {latestJob.worker_id ? (
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-gx-muted">
                  Worker
                </dt>
                <dd className="mt-0.5 break-all text-gx-ink">
                  {latestJob.worker_id}
                </dd>
              </div>
            ) : null}
            {latestJob.error ? (
              <div className="sm:col-span-2">
                <dt className="text-xs uppercase tracking-wide text-gx-muted">
                  Error
                </dt>
                <dd className="mt-0.5 text-gx-danger" role="alert">
                  {latestJob.error}
                </dd>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wide text-gx-muted">
                Job id
              </dt>
              <dd className="mt-0.5 break-all font-mono text-xs text-gx-muted">
                {latestJob.id}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-gx-muted">
            Aún no hay jobs Shalom para esta oportunidad.
          </p>
        )}
      </div>

      <form action={enqueueAction} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="leadId" value={leadId} />
        <h3 className="text-sm font-semibold text-gx-ink sm:col-span-2">
          Datos del envío
        </h3>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Origen (agencia)</span>
          <input
            name="origin"
            type="text"
            placeholder={SHALOM_PLACEHOLDER_ORIGIN}
            className="gx-input"
            autoComplete="off"
            disabled={enqueueBlocked}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Destino (agencia)</span>
          <input
            name="destination"
            type="text"
            placeholder={SHALOM_PLACEHOLDER_DESTINATION}
            className="gx-input"
            autoComplete="off"
            disabled={enqueueBlocked}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
          <span className="font-medium text-gx-ink">
            DNI / documento destinatario
          </span>
          <input
            name="recipientDocument"
            type="text"
            defaultValue={contactDocumentNumber ?? ""}
            placeholder="12345678"
            maxLength={12}
            className="gx-input"
            autoComplete="off"
            disabled={enqueueBlocked}
          />
        </label>
        <p className="text-xs text-gx-muted sm:col-span-2">
          El DNI se prellena desde el contacto (puedes corregirlo aquí). Si
          dejas vacío origen/destino, se usan placeholders (
          {SHALOM_PLACEHOLDER_ORIGIN} / {SHALOM_PLACEHOLDER_DESTINATION}). Nombre
          y teléfono salen del contacto; confirm=false (review seguro).
        </p>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={enqueueBlocked}
            className="gx-btn-primary"
            title={
              !eligibility.ok
                ? eligibility.reason
                : busyJob
                  ? "Ya hay un job PENDING o CLAIMED para esta oportunidad."
                  : undefined
            }
          >
            {enqueueButtonLabel}
          </button>
        </div>
        {enqueueState.error ? (
          <p className="text-sm text-gx-danger sm:col-span-2" role="alert">
            {enqueueState.error}
          </p>
        ) : null}
        {enqueueState.success ? (
          <p
            className="text-sm text-gx-brand-deep sm:col-span-2"
            role="status"
          >
            {enqueueState.success}
          </p>
        ) : null}
      </form>

      <form action={saveAction} className="grid gap-3 border-t border-gx-line/70 pt-5 sm:grid-cols-2">
        <input type="hidden" name="leadId" value={leadId} />
        <h3 className="text-sm font-semibold text-gx-ink sm:col-span-2">
          Guía / clave / tracking
        </h3>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Guía Shalom</span>
          <input
            name="shalomGuide"
            type="text"
            defaultValue={shalomGuide ?? ""}
            className="gx-input"
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Clave Shalom</span>
          <input
            name="shalomKey"
            type="text"
            defaultValue={shalomKey ?? ""}
            className="gx-input"
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
          <span className="font-medium text-gx-ink">Tracking Shalom</span>
          <input
            name="shalomTracking"
            type="text"
            defaultValue={shalomTracking ?? ""}
            className="gx-input"
            autoComplete="off"
          />
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={savePending}
            className="gx-btn-secondary"
          >
            {savePending ? "Guardando…" : "Guardar datos Shalom"}
          </button>
        </div>
        {saveState.error ? (
          <p className="text-sm text-gx-danger sm:col-span-2" role="alert">
            {saveState.error}
          </p>
        ) : null}
        {saveState.success ? (
          <p
            className="text-sm text-gx-brand-deep sm:col-span-2"
            role="status"
          >
            {saveState.success}
          </p>
        ) : null}
      </form>
    </section>
  );
}
