"use client";

import { useActionState, useState } from "react";
import {
  deleteContactAction,
  updateContactAction,
  type ContactActionState,
} from "@/app/(dashboard)/contacts/actions";
import type { ContactRow as Contact } from "@/types/database";

const initial: ContactActionState = {};

export function ContactRow({ contact }: { contact: Contact }) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(
    updateContactAction,
    initial,
  );

  if (!editing) {
    return (
      <tr className="border-t border-gx-line/80">
        <td className="px-4 py-3 text-sm font-medium text-gx-ink">
          {contact.name}
        </td>
        <td className="px-4 py-3 text-sm text-gx-muted">
          {contact.phone_e164 ?? "—"}
        </td>
        <td className="px-4 py-3 text-sm text-gx-muted">
          {contact.email ?? "—"}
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
            <form action={deleteContactAction}>
              <input type="hidden" name="id" value={contact.id} />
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
      <td colSpan={4} className="px-4 py-3">
        <form action={formAction} className="grid gap-2 sm:grid-cols-4">
          <input type="hidden" name="id" value={contact.id} />
          <input
            name="name"
            defaultValue={contact.name}
            required
            className="gx-input py-1.5 text-sm"
          />
          <input
            name="phoneE164"
            defaultValue={contact.phone_e164 ?? ""}
            placeholder="+51987654321"
            className="gx-input py-1.5 text-sm"
          />
          <input
            name="email"
            type="email"
            defaultValue={contact.email ?? ""}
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
            <p className="sm:col-span-4 text-sm text-gx-danger">{state.error}</p>
          ) : null}
          {state.success ? (
            <p className="sm:col-span-4 text-sm text-gx-brand-deep">
              {state.success}
            </p>
          ) : null}
        </form>
      </td>
    </tr>
  );
}
