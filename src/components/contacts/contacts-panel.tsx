"use client";

import { useMemo, useState } from "react";
import type { ContactRow as Contact } from "@/types/database";
import { ContactCreateForm } from "./contact-create-form";
import { ContactRow } from "./contact-row";

export function ContactsPanel({ contacts }: { contacts: Contact[] }) {
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((contact) => {
      const haystack = [
        contact.name,
        contact.email ?? "",
        contact.phone_e164 ?? "",
        contact.document_number ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [contacts, query]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Buscar contactos</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre, DNI, email o teléfono…"
            className="gx-input max-w-md"
            aria-label="Buscar contactos"
          />
        </label>
        <button
          type="button"
          className="gx-btn-primary shrink-0"
          onClick={() => setCreateOpen(true)}
        >
          Crear Nuevo Contacto
        </button>
      </div>

      <div className="gx-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="border-b border-gx-line bg-gx-surface/80 text-xs uppercase tracking-wide text-gx-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Nombre</th>
                <th className="px-4 py-3 font-semibold">DNI</th>
                <th className="px-4 py-3 font-semibold">Teléfono</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center">
                    {contacts.length === 0 ? (
                      <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
                        <p className="text-sm text-gx-muted">
                          No hay contactos todavía. Crea el primero para poder
                          vincular oportunidades.
                        </p>
                        <button
                          type="button"
                          className="gx-btn-primary"
                          onClick={() => setCreateOpen(true)}
                        >
                          Crear primer contacto
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-gx-muted">
                        Ningún contacto coincide con la búsqueda.
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((contact) => (
                  <ContactRow key={contact.id} contact={contact} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-gx-ink/45 p-4 sm:items-center"
          role="presentation"
          onClick={() => setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-contact-title"
            className="gx-panel w-full max-w-lg p-5 shadow-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="create-contact-title"
                  className="font-display text-xl font-semibold text-gx-ink"
                >
                  Nuevo contacto
                </h2>
                <p className="mt-1 text-sm text-gx-muted">
                  Teléfono E.164 (ej. +51987654321). DNI opcional; hace falta
                  para encolar Shalom.
                </p>
              </div>
              <button
                type="button"
                className="gx-btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setCreateOpen(false)}
              >
                Cerrar
              </button>
            </div>
            <ContactCreateForm
              onSuccess={() => setCreateOpen(false)}
              embedded
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
