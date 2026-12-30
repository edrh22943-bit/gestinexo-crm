"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  deleteContactAction,
  updateContactAction,
  type ContactActionState,
} from "@/app/(dashboard)/contacts/actions";
import {
  SaleFlowLauncher,
  type SaleFlowOption,
} from "@/components/flows/sale-flow-launcher";
import { formatLeadAmount } from "@/lib/leads/amount";
import type { ContactRow as Contact, LeadRow as Lead } from "@/types/database";

const initial: ContactActionState = {};

export type ContactLeadSummary = {
  lead: Lead;
  stageName: string;
};

export function ContactDetail({
  contact,
  leads,
  saleFlows,
  flowsSchemaMissing,
}: {
  contact: Contact;
  leads: ContactLeadSummary[];
  saleFlows: SaleFlowOption[];
  flowsSchemaMissing: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(
    updateContactAction,
    initial,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteContactAction,
    initial,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/contacts" className="gx-btn-secondary px-3 py-1.5 text-xs">
          ← Contactos
        </Link>
        <Link href="/leads" className="gx-btn-secondary px-3 py-1.5 text-xs">
          Oportunidades
        </Link>
        <a href="#flujos-mensajes" className="gx-btn-secondary px-3 py-1.5 text-xs">
          Flujos
        </a>
      </div>

      <div className="gx-panel p-5 sm:p-6">
        {!editing ? (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
                Contacto
              </p>
              <h1 className="mt-1 font-display text-3xl font-semibold text-gx-ink">
                {contact.name}
              </h1>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  Teléfono
                </dt>
                <dd className="mt-1 text-sm text-gx-ink">
                  {contact.phone_e164 ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  DNI / documento
                </dt>
                <dd className="mt-1 text-sm text-gx-ink">
                  {contact.document_number ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  Email
                </dt>
                <dd className="mt-1 text-sm text-gx-ink">
                  {contact.email ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  Ciudad
                </dt>
                <dd className="mt-1 text-sm text-gx-ink">
                  {contact.city ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-gx-muted">
                  Agencia Shalom
                </dt>
                <dd className="mt-1 text-sm text-gx-ink">
                  {contact.shalom_agency ?? "—"}
                </dd>
              </div>
            </dl>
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
                      `¿Eliminar el contacto «${contact.name}»? Si tiene oportunidades, la eliminación fallará.`,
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
            {deleteState.success ? (
              <p className="text-sm text-gx-brand-deep" role="status">
                {deleteState.success}
              </p>
            ) : null}
          </div>
        ) : (
          <form action={formAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={contact.id} />
            <h2 className="font-display text-xl font-semibold text-gx-ink sm:col-span-2">
              Editar contacto
            </h2>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gx-ink">Nombre</span>
              <input
                name="name"
                defaultValue={contact.name}
                required
                className="gx-input"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gx-ink">Teléfono (E.164)</span>
              <input
                name="phoneE164"
                defaultValue={contact.phone_e164 ?? ""}
                placeholder="+51987654321"
                className="gx-input"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gx-ink">DNI / documento</span>
              <input
                name="documentNumber"
                defaultValue={contact.document_number ?? ""}
                placeholder="12345678"
                maxLength={12}
                className="gx-input"
                autoComplete="off"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gx-ink">Email</span>
              <input
                name="email"
                type="email"
                defaultValue={contact.email ?? ""}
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

      <section className="gx-panel overflow-hidden">
        <div className="border-b border-gx-line px-4 py-3 sm:px-5">
          <h2 className="font-display text-lg font-semibold text-gx-ink">
            Oportunidades vinculadas
          </h2>
          <p className="mt-0.5 text-sm text-gx-muted">
            Del negocio actual, asociadas a este contacto.
          </p>
        </div>
        {leads.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-4 py-8 sm:px-5">
            <p className="text-sm text-gx-muted">
              Este contacto aún no tiene oportunidades.
            </p>
            <Link href="/leads#nueva-oportunidad" className="gx-btn-primary">
              Crear oportunidad
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-gx-line">
            {leads.map(({ lead, stageName }) => (
              <li
                key={lead.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5"
              >
                <div>
                  <Link
                    href={`/leads/${lead.id}`}
                    className="font-medium text-gx-ink hover:text-gx-brand-deep"
                  >
                    {lead.title}
                  </Link>
                  <p className="text-xs text-gx-muted">
                    {stageName} · {formatLeadAmount(lead.amount)}
                  </p>
                </div>
                <Link
                  href={`/leads/${lead.id}`}
                  className="gx-btn-secondary px-2.5 py-1 text-xs"
                >
                  Ver
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div id="flujos-mensajes">
        <SaleFlowLauncher
          flows={saleFlows}
          query={{ contactId: contact.id }}
          schemaMissing={flowsSchemaMissing}
        />
      </div>
    </div>
  );
}
