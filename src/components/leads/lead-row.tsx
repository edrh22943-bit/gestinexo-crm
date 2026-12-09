"use client";

import { useActionState, useState } from "react";
import {
  deleteLeadAction,
  updateLeadAction,
  type LeadActionState,
} from "@/app/(dashboard)/leads/actions";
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

  if (!editing) {
    return (
      <tr className="border-t border-gx-line/80">
        <td className="px-4 py-3 text-sm font-medium text-gx-ink">
          {lead.title}
        </td>
        <td className="px-4 py-3 text-sm text-gx-muted">{contactName}</td>
        <td className="px-4 py-3 text-sm text-gx-muted">{stageName}</td>
        <td className="px-4 py-3 text-sm text-gx-muted">
          {lead.amount != null ? lead.amount.toLocaleString("es-PE") : "—"}
        </td>
        <td className="px-4 py-3 text-right">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="gx-btn-secondary px-2.5 py-1 text-xs"
            >
              Editar
            </button>
            <form action={deleteLeadAction}>
              <input type="hidden" name="id" value={lead.id} />
              <button type="submit" className="gx-btn-danger">
                Eliminar
              </button>
            </form>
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
            type="number"
            min="0"
            step="0.01"
            defaultValue={lead.amount ?? ""}
            className="gx-input py-1.5 text-sm"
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
            <p className="sm:col-span-5 text-sm text-gx-danger">{state.error}</p>
          ) : null}
          {state.success ? (
            <p className="sm:col-span-5 text-sm text-gx-brand-deep">
              {state.success}
            </p>
          ) : null}
        </form>
      </td>
    </tr>
  );
}
