"use client";

import Link from "next/link";
import { useActionState, useOptimistic, useState, useTransition } from "react";
import {
  moveLeadStageAction,
  type LeadActionState,
} from "@/app/(dashboard)/leads/actions";
import {
  applyYapeTemplateAction,
  createStageAction,
  updateStageAction,
  type StageActionState,
} from "@/app/(dashboard)/pipeline/actions";
import {
  coerceLeadAmount,
  formatLeadAmount,
  formatMoneyPEN,
} from "@/lib/leads/amount";
import {
  formatLeadPaymentReview,
  leadProofPresent,
} from "@/lib/leads/payment";
import { isClosedStageName } from "@/lib/pipeline/stages";
import type { LeadRow as Lead, PipelineStageRow } from "@/types/database";

export type PipelineBoardLead = {
  lead: Lead;
  contactName: string;
};

export type PipelineBoardStage = Pick<
  PipelineStageRow,
  "id" | "name" | "position" | "pipeline_id"
>;

type BoardLead = PipelineBoardLead & { stageId: string };

const moveInitial: LeadActionState = {};
const stageInitial: StageActionState = {};

export function PipelineBoard({
  pipelineId,
  pipelineName,
  stages,
  items,
}: {
  pipelineId: string;
  pipelineName: string;
  stages: PipelineBoardStage[];
  items: PipelineBoardLead[];
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const initialBoard: BoardLead[] = items.map((item) => ({
    ...item,
    stageId: item.lead.stage_id,
  }));

  const [optimisticItems, setOptimisticStage] = useOptimistic(
    initialBoard,
    (current, update: { leadId: string; stageId: string }) =>
      current.map((item) =>
        item.lead.id === update.leadId
          ? { ...item, stageId: update.stageId }
          : item,
      ),
  );

  const [createState, createAction, createPending] = useActionState(
    createStageAction,
    stageInitial,
  );
  const [yapeState, yapeAction, yapePending] = useActionState(
    applyYapeTemplateAction,
    stageInitial,
  );

  function moveLead(leadId: string, stageId: string, fromStageId: string) {
    if (!stageId || stageId === fromStageId) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      setOptimisticStage({ leadId, stageId });
      const fd = new FormData();
      fd.set("id", leadId);
      fd.set("stageId", stageId);
      fd.set("pipelineId", pipelineId);
      const result = await moveLeadStageAction(moveInitial, fd);
      if (result.error) {
        setError(result.error);
      } else {
        setMessage(result.success ?? "Etapa actualizada");
      }
    });
  }

  if (!pipelineId || stages.length === 0) {
    return (
      <div className="gx-panel flex flex-col items-start gap-3 p-6">
        <p className="text-sm text-gx-muted">
          Todavía no hay embudo con etapas. Se crean al registrarte (seed
          «Ventas»). Si ya tienes cuenta, vuelve a iniciar sesión o crea una
          etapa abajo cuando exista el embudo.
        </p>
        <Link href="/leads" className="gx-btn-secondary">
          Ir a Oportunidades
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
            Embudo
          </p>
          <h2 className="font-display text-xl font-semibold text-gx-ink">
            {pipelineName}
          </h2>
          <p className="mt-1 text-sm text-gx-muted">
            Arrastra tarjetas entre columnas o cambia la etapa con el selector.
          </p>
        </div>
        {(message || error || pending) && (
          <p
            className={`text-sm ${error ? "text-gx-danger" : "text-gx-brand-deep"}`}
            role={error ? "alert" : "status"}
          >
            {error ?? (pending ? "Moviendo…" : message)}
          </p>
        )}
      </div>

      <div className="-mx-1 overflow-x-auto pb-2">
        <div className="flex min-w-max gap-3 px-1">
          {stages.map((stage) => {
            const columnLeads = optimisticItems.filter(
              (item) => item.stageId === stage.id,
            );
            const columnTotal = columnLeads.reduce((sum, item) => {
              return sum + (coerceLeadAmount(item.lead.amount) ?? 0);
            }, 0);
            const closed = isClosedStageName(stage.name);

            return (
              <StageColumn
                key={stage.id}
                stage={stage}
                closed={closed}
                leads={columnLeads}
                stages={stages}
                columnTotal={columnTotal}
                onMove={moveLead}
                disabled={pending}
              />
            );
          })}
        </div>
      </div>

      <div className="gx-panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <form action={createAction} className="grid gap-2">
          <h3 className="font-display text-base font-semibold text-gx-ink">
            Nueva etapa
          </h3>
          <input type="hidden" name="pipelineId" value={pipelineId} />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-gx-ink">Nombre</span>
            <input
              name="name"
              required
              placeholder="Ej. Propuesta"
              className="gx-input"
            />
          </label>
          {createState.error ? (
            <p className="text-sm text-gx-danger" role="alert">
              {createState.error}
            </p>
          ) : null}
          {createState.success ? (
            <p className="text-sm text-gx-brand-deep" role="status">
              {createState.success}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={createPending}
            className="gx-btn-primary w-fit"
          >
            {createPending ? "Guardando…" : "Agregar etapa"}
          </button>
        </form>

        <div className="grid gap-2">
          <h3 className="font-display text-base font-semibold text-gx-ink">
            Renombrar etapa
          </h3>
          <RenameStageForm stages={stages} />
        </div>

        <form action={yapeAction} className="grid gap-2 sm:col-span-2">
          <h3 className="font-display text-base font-semibold text-gx-ink">
            Plantilla Yape (WhatsApp)
          </h3>
          <p className="text-sm text-gx-muted">
            Asegura las etapas: Lead → Adelanto pendiente → Adelanto OK →
            Enviado Shalom → Saldo pendiente → Entregado. No borra etapas
            extra (p. ej. Perdido).
          </p>
          <input type="hidden" name="pipelineId" value={pipelineId} />
          {yapeState.error ? (
            <p className="text-sm text-gx-danger" role="alert">
              {yapeState.error}
            </p>
          ) : null}
          {yapeState.success ? (
            <p className="text-sm text-gx-brand-deep" role="status">
              {yapeState.success}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={yapePending}
            className="gx-btn-secondary w-fit"
          >
            {yapePending ? "Aplicando…" : "Aplicar plantilla Yape"}
          </button>
        </form>
      </div>
    </div>
  );
}

function StageColumn({
  stage,
  closed,
  leads,
  stages,
  columnTotal,
  onMove,
  disabled,
}: {
  stage: PipelineBoardStage;
  closed: boolean;
  leads: BoardLead[];
  stages: PipelineBoardStage[];
  columnTotal: number;
  onMove: (leadId: string, stageId: string, fromStageId: string) => void;
  disabled: boolean;
}) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <section
      aria-label={`Etapa ${stage.name}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const leadId = e.dataTransfer.getData("text/lead-id");
        const fromStageId = e.dataTransfer.getData("text/from-stage");
        if (leadId) {
          onMove(leadId, stage.id, fromStageId);
        }
      }}
      className={`flex w-72 shrink-0 flex-col rounded-2xl border bg-gx-surface/70 ${
        dragOver ? "border-gx-brand bg-gx-brand-soft/40" : "border-gx-line"
      } ${closed ? "opacity-95" : ""}`}
    >
      <header className="border-b border-gx-line px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate text-sm font-semibold text-gx-ink">
            {stage.name}
          </h3>
          <span className="rounded-md bg-gx-panel px-2 py-0.5 text-xs font-medium text-gx-muted">
            {leads.length}
          </span>
        </div>
        <p className="mt-1 text-xs text-gx-muted">
          {formatMoneyPEN(columnTotal)}
          {closed ? " · cerrada" : ""}
        </p>
      </header>

      <div className="flex flex-1 flex-col gap-2 p-2">
        {leads.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gx-line px-3 py-6 text-center text-xs text-gx-muted">
            Sin oportunidades
          </p>
        ) : (
          leads.map((item) => (
            <KanbanCard
              key={item.lead.id}
              item={item}
              stages={stages}
              disabled={disabled}
              onMove={onMove}
            />
          ))
        )}
      </div>
    </section>
  );
}

function KanbanCard({
  item,
  stages,
  disabled,
  onMove,
}: {
  item: BoardLead;
  stages: PipelineBoardStage[];
  disabled: boolean;
  onMove: (leadId: string, stageId: string, fromStageId: string) => void;
}) {
  return (
    <article
      draggable={!disabled}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/lead-id", item.lead.id);
        e.dataTransfer.setData("text/from-stage", item.stageId);
        e.dataTransfer.effectAllowed = "move";
      }}
      className="cursor-grab rounded-xl border border-gx-line bg-gx-panel p-3 shadow-sm active:cursor-grabbing"
    >
      <Link
        href={`/leads/${item.lead.id}`}
        className="font-medium text-gx-ink hover:text-gx-brand-deep"
      >
        {item.lead.title}
      </Link>
      <p className="mt-1 truncate text-xs text-gx-muted">{item.contactName}</p>
      <p className="mt-1 text-sm font-semibold text-gx-ink">
        {formatLeadAmount(item.lead.amount)}
      </p>
      <p className="mt-0.5 text-xs text-gx-muted">
        {formatLeadPaymentReview(
          item.lead.payment_status,
          leadProofPresent(item.lead),
        )}
      </p>
      <label className="mt-2 flex flex-col gap-1 text-xs">
        <span className="font-medium text-gx-muted">Mover a</span>
        <select
          className="gx-input py-1.5 text-xs"
          value={item.stageId}
          disabled={disabled}
          aria-label={`Cambiar etapa de ${item.lead.title}`}
          onChange={(e) => onMove(item.lead.id, e.target.value, item.stageId)}
        >
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
    </article>
  );
}

function RenameStageForm({ stages }: { stages: PipelineBoardStage[] }) {
  const [state, formAction, pending] = useActionState(
    updateStageAction,
    stageInitial,
  );
  const [stageId, setStageId] = useState(stages[0]?.id ?? "");
  const current = stages.find((s) => s.id === stageId);

  if (stages.length === 0) {
    return (
      <p className="text-sm text-gx-muted">No hay etapas para renombrar.</p>
    );
  }

  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="id" value={stageId} />
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Etapa</span>
        <select
          className="gx-input"
          value={stageId}
          onChange={(e) => setStageId(e.target.value)}
        >
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Nuevo nombre</span>
        <input
          key={stageId}
          name="name"
          required
          defaultValue={current?.name ?? ""}
          className="gx-input"
        />
      </label>
      {state.error ? (
        <p className="text-sm text-gx-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="text-sm text-gx-brand-deep" role="status">
          {state.success}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="gx-btn-secondary w-fit">
        {pending ? "Guardando…" : "Guardar nombre"}
      </button>
    </form>
  );
}
