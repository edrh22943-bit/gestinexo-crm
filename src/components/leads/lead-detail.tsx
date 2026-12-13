"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  deleteLeadAction,
  moveLeadStageAction,
  updateLeadAction,
  type LeadActionState,
} from "@/app/(dashboard)/leads/actions";
import { coerceLeadAmount, formatLeadAmount } from "@/lib/leads/amount";
import type { LeadFormOption } from "./lead-create-form";
import type { LeadRow as Lead } from "@/types/database";

const initial: LeadActionState = {};

export function LeadDetail({
  lead,
  contactName,
  stageName,
  contacts,
  stages,
  pipelineId,
}: {
  lead: Lead;
  contactName: string;
  stageName: string;
  contacts: LeadFormOption[];
  stages: LeadFormOption[];
  pipelineId: string;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(updateLeadAction, initial);
  const [moveState, moveAction, movePending] = useActionState(
    moveLeadStageAction,
    initial,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteLeadAction,
    initial,
  );
  const amountValue = coerceLeadAmount(lead.amount);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/leads" className="gx-btn-secondary px-3 py-1.5 text-xs">
          ← Oportunidades
        </Link>
        <Link href="/pipeline" className="gx-btn-secondary px-3 py-1.5 text-xs">
          Ver embudo
        </Link>
      </div>

      <div className="gx-panel p-5 sm:p-6">
        {!editing ? (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
                Oportunidad
              </p>
              <h1 className="mt-1 font-display text-3xl font-semibold text-gx-ink">
                {lead.title}
              </h1>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  Contacto
                </dt>
                <dd className="mt-1 text-sm text-gx-ink">
                  <Link
                    href={`/contacts/${lead.contact_id}`}
                    className="font-medium text-gx-brand-deep hover:underline"
                  >
                    {contactName}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  Etapa
                </dt>
                <dd className="mt-1 text-sm text-gx-ink">{stageName}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  Monto
                </dt>
                <dd className="mt-1 text-sm font-semibold text-gx-ink">
                  {formatLeadAmount(lead.amount)}
                </dd>
              </div>
            </dl>

            <form action={moveAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={lead.id} />
              <input type="hidden" name="pipelineId" value={pipelineId} />
              <label className="flex min-w-[12rem] flex-1 flex-col gap-1.5 text-sm">
                <span className="font-medium text-gx-ink">Cambiar etapa</span>
                <select
                  name="stageId"
                  defaultValue={lead.stage_id}
                  required
                  className="gx-input"
                >
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                disabled={movePending}
                className="gx-btn-primary"
              >
                {movePending ? "…" : "Mover"}
              </button>
            </form>
            {moveState.error ? (
              <p className="text-sm text-gx-danger" role="alert">
                {moveState.error}
              </p>
            ) : null}
            {moveState.success ? (
              <p className="text-sm text-gx-brand-deep" role="status">
                {moveState.success}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="gx-btn-secondary"
                onClick={() => setEditing(true)}
              >
                Editar
              </button>
              <form
                action={deleteAction}
                onSubmit={(e) => {
                  if (
                    !window.confirm(
                      `¿Eliminar la oportunidad «${lead.title}»? Esta acción no se puede deshacer.`,
                    )
                  ) {
                    e.preventDefault();
                  }
                }}
              >
                <input type="hidden" name="id" value={lead.id} />
                <button
                  type="submit"
                  disabled={deletePending}
                  className="gx-btn-danger px-4 py-2"
                >
                  {deletePending ? "…" : "Eliminar"}
                </button>
              </form>
            </div>
            {deleteState.error ? (
              <p className="text-sm text-gx-danger" role="alert">
                {deleteState.error}
              </p>
            ) : null}
          </div>
        ) : (
          <form action={formAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={lead.id} />
            <input type="hidden" name="pipelineId" value={pipelineId} />
            <h2 className="font-display text-xl font-semibold text-gx-ink sm:col-span-2">
              Editar oportunidad
            </h2>
            <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
              <span className="font-medium text-gx-ink">Título</span>
              <input
                name="title"
                defaultValue={lead.title}
                required
                className="gx-input"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gx-ink">Contacto</span>
              <select
                name="contactId"
                defaultValue={lead.contact_id}
                required
                className="gx-input"
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gx-ink">Etapa</span>
              <select
                name="stageId"
                defaultValue={lead.stage_id}
                required
                className="gx-input"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gx-ink">Monto</span>
              <input
                name="amount"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                defaultValue={amountValue == null ? "" : String(amountValue)}
                className="gx-input"
              />
            </label>
            {state.error ? (
              <p className="text-sm text-gx-danger sm:col-span-2" role="alert">
                {state.error}
              </p>
            ) : null}
            {state.success ? (
              <p
                className="text-sm text-gx-brand-deep sm:col-span-2"
                role="status"
              >
                {state.success}
              </p>
            ) : null}
            <div className="flex gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={pending}
                className="gx-btn-primary"
              >
                {pending ? "Guardando…" : "Guardar"}
              </button>
              <button
                type="button"
                className="gx-btn-secondary"
                onClick={() => setEditing(false)}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
