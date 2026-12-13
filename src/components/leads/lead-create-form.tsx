"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  createLeadAction,
  type LeadActionState,
} from "@/app/(dashboard)/leads/actions";

const initial: LeadActionState = {};

export type LeadFormOption = { id: string; label: string };

export function LeadCreateForm({
  contacts,
  stages,
  pipelineId,
}: {
  contacts: LeadFormOption[];
  stages: LeadFormOption[];
  pipelineId: string;
}) {
  const [state, formAction, pending] = useActionState(createLeadAction, initial);

  if (!pipelineId || contacts.length === 0 || stages.length === 0) {
    const needsContact = contacts.length === 0;
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <p>
          Para crear oportunidades necesitas al menos un contacto y un embudo con
          etapas (se crean al registrarte).
          {needsContact
            ? " Crea un contacto primero."
            : " Revisa que el embudo tenga etapas."}
        </p>
        {needsContact ? (
          <p className="mt-2">
            <Link
              href="/contacts"
              className="font-semibold text-gx-brand-deep underline underline-offset-2 hover:text-gx-ink"
            >
              Ir a Contactos
            </Link>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      action={formAction}
      className="gx-panel grid gap-3 p-4 sm:grid-cols-2 sm:p-5"
    >
      <h2 className="font-display text-lg font-semibold text-gx-ink sm:col-span-2">
        Nueva oportunidad
      </h2>
      <input type="hidden" name="pipelineId" value={pipelineId} />
      <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
        <span className="font-medium text-gx-ink">Título</span>
        <input name="title" required className="gx-input" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Contacto</span>
        <select name="contactId" required className="gx-input">
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Etapa</span>
        <select name="stageId" required className="gx-input">
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Monto (opcional)</span>
        <input
          name="amount"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          autoComplete="off"
          className="gx-input"
        />
      </label>
      {state.error ? (
        <p className="sm:col-span-2 text-sm text-gx-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="sm:col-span-2 text-sm text-gx-brand-deep" role="status">
          {state.success}
        </p>
      ) : null}
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="gx-btn-primary">
          {pending ? "Guardando…" : "Crear oportunidad"}
        </button>
      </div>
    </form>
  );
}
