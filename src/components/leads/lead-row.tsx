"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  deleteLeadAction,
  updateLeadAction,
  type LeadActionState,
} from "@/app/(dashboard)/leads/actions";
import { coerceLeadAmount, formatLeadAmount } from "@/lib/leads/amount";
import type { LeadFormOption } from "./lead-create-form";
import type { LeadRow as Lead } from "@/types/database";

const initial: LeadActionState = {};

export function LeadRow({
  lead,
  contacts,
  stages,
  pipelineId,
  contactName,
  stageName,
}: {
  lead: Lead;
  contacts: LeadFormOption[];
  stages: LeadFormOption[];
  pipelineId: string;
  contactName: string;
  stageName: string;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(updateLeadAction, initial);
  const [deleteState, deleteFormAction, deletePending] = useActionState(
    deleteLeadAction,
    initial,
  );
  const amountValue = coerceLeadAmount(lead.amount);

  if (!editing) {
    return (
      <tr className="border-t border-gx-line/80">
        <td className="px-4 py-3 text-sm font-medium text-gx-ink">
          <Link
            href={`/leads/${lead.id}`}
            className="hover:text-gx-brand-deep hover:underline"
          >
            {lead.title}
          </Link>
        </td>
        <td className="px-4 py-3 text-sm text-gx-muted">{contactName}</td>
        <td className="px-4 py-3 text-sm text-gx-muted">{stageName}</td>
        <td className="px-4 py-3 text-sm text-gx-muted">
          {formatLeadAmount(lead.amount)}
        </td>
        <td className="px-4 py-3 text-right">
          <div className="flex flex-col items-end gap-1">
            <div className="flex justify-end gap-2">
              <Link
                href={`/leads/${lead.id}`}
                className="gx-btn-secondary px-2.5 py-1 text-xs"
              >
                Ver
              </Link>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="gx-btn-secondary px-2.5 py-1 text-xs"
              >
                Editar
              </button>
              <form
                action={deleteFormAction}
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
                  className="gx-btn-danger"
                >
                  {deletePending ? "…" : "Eliminar"}
                </button>
              </form>
            </div>
            {deleteState.error ? (
              <p className="max-w-xs text-left text-xs text-gx-danger" role="alert">
                {deleteState.error}
              </p>
            ) : null}
            {deleteState.success ? (
              <p className="text-xs text-gx-brand-deep" role="status">
                {deleteState.success}
              </p>
            ) : null}
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-t border-gx-line bg-gx-brand-soft/40">
      <td colSpan={5} className="px-4 py-3">
        <form action={formAction} className="grid gap-2 sm:grid-cols-5">
          <input type="hidden" name="id" value={lead.id} />
          <input type="hidden" name="pipelineId" value={pipelineId} />
          <input
            name="title"
            defaultValue={lead.title}
            required
            className="gx-input py-1.5 text-sm"
          />
          <select
            name="contactId"
            defaultValue={lead.contact_id}
            required
            className="gx-input py-1.5 text-sm"
          >
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            name="stageId"
            defaultValue={lead.stage_id}
            required
            className="gx-input py-1.5 text-sm"
          >
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <input
            name="amount"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={amountValue == null ? "" : String(amountValue)}
            className="gx-input py-1.5 text-sm"
            aria-label="Monto"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="gx-btn-primary px-3 py-1.5 text-xs"
            >
              {pending ? "…" : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="gx-btn-secondary px-3 py-1.5 text-xs"
            >
              Cancelar
            </button>
          </div>
          {state.error ? (
            <p className="sm:col-span-5 text-sm text-gx-danger" role="alert">
              {state.error}
            </p>
          ) : null}
          {state.success ? (
            <p className="sm:col-span-5 text-sm text-gx-brand-deep" role="status">
              {state.success}
            </p>
          ) : null}
        </form>
      </td>
    </tr>
  );
}
