"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatLeadAmount } from "@/lib/leads/amount";
import {
  formatLeadPaymentReview,
  leadProofPresent,
} from "@/lib/leads/payment";
import type { LeadRow as Lead } from "@/types/database";
import type { LeadFormOption } from "./lead-create-form";
import { LeadRow } from "./lead-row";

export type LeadListItem = {
  lead: Lead;
  contactName: string;
  stageName: string;
  pipelineId: string;
};

export function LeadsPanel({
  items,
  contacts,
  stages,
  canCreate,
}: {
  items: LeadListItem[];
  contacts: LeadFormOption[];
  stages: LeadFormOption[];
  canCreate: boolean;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(({ lead, contactName, stageName }) => {
      const amountLabel = formatLeadAmount(lead.amount);
      const paymentLabel = formatLeadPaymentReview(
        lead.payment_status,
        leadProofPresent(lead),
      );
      const haystack = [
        lead.title,
        contactName,
        stageName,
        amountLabel === "—" ? "" : amountLabel,
        paymentLabel === "—" ? "" : paymentLabel,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query]);

  return (
    <div className="flex flex-col gap-4">
      <label className="flex max-w-md flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Buscar oportunidades</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Título, contacto o etapa…"
          className="gx-input"
          aria-label="Buscar oportunidades"
        />
      </label>

      <div className="gx-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="border-b border-gx-line bg-gx-surface/80 text-xs uppercase tracking-wide text-gx-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Título</th>
                <th className="px-4 py-3 font-semibold">Contacto</th>
                <th className="px-4 py-3 font-semibold">Etapa</th>
                <th className="px-4 py-3 font-semibold">Monto</th>
                <th className="px-4 py-3 font-semibold">Pago</th>
                <th className="px-4 py-3 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center">
                    {items.length === 0 ? (
                      <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
                        <p className="text-sm text-gx-muted">
                          No hay oportunidades todavía.
                          {canCreate
                            ? " Usa el formulario de arriba para crear la primera."
                            : " Crea un contacto primero para poder vincular una oportunidad."}
                        </p>
                        {!canCreate ? (
                          <Link href="/contacts" className="gx-btn-primary mt-1">
                            Ir a Contactos
                          </Link>
                        ) : (
                          <a
                            href="#nueva-oportunidad"
                            className="gx-btn-primary mt-1"
                          >
                            Crear primera oportunidad
                          </a>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-gx-muted">
                        Ninguna oportunidad coincide con la búsqueda.
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map(({ lead, contactName, stageName, pipelineId }) => (
                  <LeadRow
                    key={lead.id}
                    lead={lead}
                    contacts={contacts}
                    stages={stages}
                    pipelineId={pipelineId}
                    contactName={contactName}
                    stageName={stageName}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
