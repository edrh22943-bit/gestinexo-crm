"use client";

import Link from "next/link";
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
  const [deleteState, deleteFormAction, deletePending] = useActionState(
    deleteContactAction,
    initial,
  );

  if (!editing) {
    return (
      <tr className="border-t border-gx-line/80">
        <td className="px-4 py-3 text-sm font-medium text-gx-ink">
          <Link
            href={`/contacts/${contact.id}`}
            className="hover:text-gx-brand-deep hover:underline"
          >
            {contact.name}
          </Link>
        </td>
        <td className="px-4 py-3 font-mono text-sm text-gx-muted">
          {contact.document_number ?? "—"}
        </td>
        <td className="px-4 py-3 text-sm text-gx-muted">
          {contact.phone_e164 ?? "—"}
        </td>
        <td className="px-4 py-3 text-sm text-gx-muted">
          {contact.email ?? "—"}
        </td>
        <td className="px-4 py-3 text-right">
          <div className="flex flex-col items-end gap-1">
            <div className="flex justify-end gap-2">
              <Link
                href={`/contacts/${contact.id}`}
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
                      `¿Eliminar el contacto «${contact.name}»? Esta acción no se puede deshacer.`,
                    )
                  ) {
                    e.preventDefault();
                  }
                }}
              >
                <input type="hidden" name="id" value={contact.id} />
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
          <input type="hidden" name="id" value={contact.id} />
          <input
            name="name"
            defaultValue={contact.name}
            required
            className="gx-input py-1.5 text-sm"
          />
          <input
            name="documentNumber"
            defaultValue={contact.document_number ?? ""}
            placeholder="DNI"
            maxLength={12}
            className="gx-input py-1.5 text-sm"
            autoComplete="off"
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
