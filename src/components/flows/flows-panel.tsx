"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { MessageFlowRow } from "@/types/database";
import { FlowCreateForm } from "./flow-create-form";

export type FlowListItem = {
  flow: MessageFlowRow;
  stepCount: number;
};

export function FlowsPanel({ items }: { items: FlowListItem[] }) {
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(({ flow }) => flow.name.toLowerCase().includes(q));
  }, [items, query]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Buscar flujos</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre del flujo…"
            className="gx-input max-w-md"
            aria-label="Buscar flujos"
          />
        </label>
        <button
          type="button"
          className="gx-btn-primary shrink-0"
          onClick={() => setCreateOpen(true)}
        >
          Crear flujo
        </button>
      </div>

      <div className="gx-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="border-b border-gx-line bg-gx-surface/80 text-xs uppercase tracking-wide text-gx-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Nombre</th>
                <th className="px-4 py-3 font-semibold">Pasos</th>
                <th className="px-4 py-3 font-semibold">WhatsApp</th>
                <th className="px-4 py-3 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center">
                    {items.length === 0 ? (
                      <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
                        <p className="text-sm text-gx-muted">
                          No hay flujos todavía. Crea uno con mensajes, imágenes
                          y videos en el orden de la venta.
                        </p>
                        <button
                          type="button"
                          className="gx-btn-primary"
                          onClick={() => setCreateOpen(true)}
                        >
                          Crear primer flujo
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-gx-muted">
                        Ningún flujo coincide con la búsqueda.
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map(({ flow, stepCount }) => (
                  <tr key={flow.id} className="border-t border-gx-line/80">
                    <td className="px-4 py-3 text-sm font-medium text-gx-ink">
                      <Link
                        href={`/flows/${flow.id}`}
                        className="hover:text-gx-brand-deep hover:underline"
                      >
                        {flow.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-gx-muted">
                      {stepCount}
                    </td>
                    <td className="px-4 py-3 text-sm text-gx-muted">
                      {flow.is_active ? "Activo" : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/flows/${flow.id}/usar`}
                          className="gx-btn-secondary px-2.5 py-1 text-xs"
                        >
                          Usar
                        </Link>
                        <Link
                          href={`/flows/${flow.id}`}
                          className="gx-btn-secondary px-2.5 py-1 text-xs"
                        >
                          Editar
                        </Link>
                      </div>
                    </td>
                  </tr>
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
            aria-labelledby="create-flow-title"
            className="gx-panel w-full max-w-lg p-5 shadow-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="create-flow-title"
                  className="font-display text-xl font-semibold text-gx-ink"
                >
                  Nuevo flujo
                </h2>
                <p className="mt-1 text-sm text-gx-muted">
                  Luego agregas los pasos: texto, imagen o video.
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
            <FlowCreateForm embedded />
          </div>
        </div>
      ) : null}
    </div>
  );
}
