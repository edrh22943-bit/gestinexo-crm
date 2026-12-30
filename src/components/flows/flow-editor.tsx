"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  createStepAction,
  deleteFlowAction,
  deleteStepAction,
  moveStepAction,
  setActiveFlowAction,
  updateFlowAction,
  updateStepAction,
  type FlowActionState,
} from "@/app/(dashboard)/flows/actions";
import type { FlowStepView } from "@/lib/flows/views";
import type { MessageFlowRow } from "@/types/database";
import { StepMediaPreview } from "./step-media-preview";

const initial: FlowActionState = {};

const FILE_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";

const FILE_INPUT_CLASS =
  "text-sm text-gx-ink file:mr-3 file:rounded-lg file:border-0 file:bg-gx-brand-soft file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-gx-ink";

function StepCard({
  flowId,
  step,
  index,
  total,
}: {
  flowId: string;
  step: FlowStepView;
  index: number;
  total: number;
}) {
  const [updateState, updateAction, updatePending] = useActionState(
    updateStepAction,
    initial,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteStepAction,
    initial,
  );
  const [moveState, moveAction, movePending] = useActionState(
    moveStepAction,
    initial,
  );
  const media = step.media?.length
    ? step.media
    : step.mediaKind
      ? [
          {
            id: `legacy:${step.id}`,
            kind: step.mediaKind,
            url: step.mediaUrl,
            mime: step.mediaMime,
          },
        ]
      : [];

  return (
    <article className="gx-panel p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
          Paso {index + 1} de {total}
        </p>
        <div className="flex flex-wrap gap-2">
          <form action={moveAction}>
            <input type="hidden" name="id" value={step.id} />
            <input type="hidden" name="flowId" value={flowId} />
            <input type="hidden" name="direction" value="up" />
            <button
              type="submit"
              disabled={movePending || index === 0}
              className="gx-btn-secondary px-2.5 py-1 text-xs"
            >
              Subir
            </button>
          </form>
          <form action={moveAction}>
            <input type="hidden" name="id" value={step.id} />
            <input type="hidden" name="flowId" value={flowId} />
            <input type="hidden" name="direction" value="down" />
            <button
              type="submit"
              disabled={movePending || index === total - 1}
              className="gx-btn-secondary px-2.5 py-1 text-xs"
            >
              Bajar
            </button>
          </form>
        </div>
      </div>

      <form action={updateAction} className="grid gap-3">
        <input type="hidden" name="id" value={step.id} />
        <input type="hidden" name="flowId" value={flowId} />
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Texto del mensaje</span>
          <textarea
            name="bodyText"
            defaultValue={step.bodyText ?? ""}
            rows={4}
            maxLength={4096}
            className="gx-input min-h-[6rem]"
            placeholder="Escribe el mensaje de este paso…"
          />
        </label>

        {media.length > 0 ? (
          <div className="grid gap-3">
            {media.map((item, mediaIndex) => (
              <div key={item.id} className="grid gap-2">
                <p className="text-xs font-medium text-gx-muted">
                  Archivo {mediaIndex + 1} de {media.length}
                </p>
                <StepMediaPreview
                  kind={item.kind}
                  url={item.url}
                  mime={item.mime}
                />
                <label className="flex items-center gap-2 text-sm text-gx-ink">
                  <input
                    type="checkbox"
                    name="removeMediaId"
                    value={item.id}
                  />
                  Quitar {item.kind === "video" ? "este video" : "esta imagen"}
                </label>
              </div>
            ))}
          </div>
        ) : null}

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">
            {media.length > 0
              ? "Agregar imágenes o videos"
              : "Imágenes o videos (opcional)"}
          </span>
          <input
            type="file"
            name="media"
            multiple
            accept={FILE_ACCEPT}
            className={FILE_INPUT_CLASS}
          />
          <span className="text-xs text-gx-muted">
            Puedes elegir varios a la vez. Cada imagen hasta 5 MB. Cada video
            hasta 16 MB. WhatsApp envía JPG, PNG y MP4.
          </span>
        </label>

        {updateState.error ? (
          <p className="text-sm text-gx-danger" role="alert">
            {updateState.error}
          </p>
        ) : null}
        {updateState.success ? (
          <p className="text-sm text-gx-brand-deep" role="status">
            {updateState.success}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={updatePending}
            className="gx-btn-primary"
          >
            {updatePending ? "Guardando…" : "Guardar paso"}
          </button>
        </div>
      </form>

      <form
        action={deleteAction}
        className="mt-3"
        onSubmit={(e) => {
          if (
            !window.confirm(
              `¿Eliminar el paso ${index + 1}? Esta acción no se puede deshacer.`,
            )
          ) {
            e.preventDefault();
          }
        }}
      >
        <input type="hidden" name="id" value={step.id} />
        <input type="hidden" name="flowId" value={flowId} />
        <button
          type="submit"
          disabled={deletePending}
          className="gx-btn-danger px-4 py-2"
        >
          {deletePending ? "…" : "Eliminar paso"}
        </button>
      </form>
      {deleteState.error ? (
        <p className="mt-2 text-sm text-gx-danger" role="alert">
          {deleteState.error}
        </p>
      ) : null}
      {moveState.error ? (
        <p className="mt-2 text-sm text-gx-danger" role="alert">
          {moveState.error}
        </p>
      ) : null}
    </article>
  );
}

export function FlowEditor({
  flow,
  steps,
}: {
  flow: MessageFlowRow;
  steps: FlowStepView[];
}) {
  const [nameState, nameAction, namePending] = useActionState(
    updateFlowAction,
    initial,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteFlowAction,
    initial,
  );
  const [activeState, activeAction, activePending] = useActionState(
    setActiveFlowAction,
    initial,
  );
  const [createState, createAction, createPending] = useActionState(
    createStepAction,
    initial,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/flows" className="gx-btn-secondary px-3 py-1.5 text-xs">
          ← Flujos
        </Link>
        <Link
          href={`/flows/${flow.id}/usar`}
          className="gx-btn-primary px-3 py-1.5 text-xs"
        >
          Usar este flujo
        </Link>
      </div>

      <div className="gx-panel p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
          Flujo de mensajes
        </p>
        <form action={nameAction} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="id" value={flow.id} />
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
            <span className="font-medium text-gx-ink">Nombre</span>
            <input
              name="name"
              defaultValue={flow.name}
              required
              maxLength={120}
              className="gx-input"
            />
          </label>
          <button
            type="submit"
            disabled={namePending}
            className="gx-btn-primary"
          >
            {namePending ? "…" : "Guardar nombre"}
          </button>
        </form>
        {nameState.error ? (
          <p className="mt-2 text-sm text-gx-danger" role="alert">
            {nameState.error}
          </p>
        ) : null}
        {nameState.success ? (
          <p className="mt-2 text-sm text-gx-brand-deep" role="status">
            {nameState.success}
          </p>
        ) : null}

        <form action={activeAction} className="mt-4">
          <input type="hidden" name="id" value={flow.id} />
          <input
            type="hidden"
            name="activate"
            value={flow.is_active ? "0" : "1"}
          />
          <button
            type="submit"
            disabled={activePending}
            className={flow.is_active ? "gx-btn-secondary" : "gx-btn-primary"}
          >
            {activePending
              ? "…"
              : flow.is_active
                ? "Dejar de responder por WhatsApp"
                : "Usar este flujo para responder por WhatsApp"}
          </button>
          <p className="mt-2 text-sm text-gx-muted">
            Solo un flujo puede estar activo. El CRM lee el mensaje del cliente
            y responde según la conversación. Los textos de este flujo sirven
            como oferta y precio. Las fotos JPG/PNG y videos MP4 se envían
            como prueba de confianza si el cliente pide foto, video o confianza.
          </p>
        </form>
        {activeState.error ? (
          <p className="mt-2 text-sm text-gx-danger" role="alert">
            {activeState.error}
          </p>
        ) : null}
        {activeState.success ? (
          <p className="mt-2 text-sm text-gx-brand-deep" role="status">
            {activeState.success}
          </p>
        ) : null}

        <form
          action={deleteAction}
          className="mt-4"
          onSubmit={(e) => {
            if (
              !window.confirm(
                `¿Eliminar el flujo «${flow.name}» y todos sus pasos? Esta acción no se puede deshacer.`,
              )
            ) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="id" value={flow.id} />
          <button
            type="submit"
            disabled={deletePending}
            className="gx-btn-danger px-4 py-2"
          >
            {deletePending ? "…" : "Eliminar flujo"}
          </button>
        </form>
        {deleteState.error ? (
          <p className="mt-2 text-sm text-gx-danger" role="alert">
            {deleteState.error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-semibold text-gx-ink">
          Pasos en orden
        </h2>
        {steps.length === 0 ? (
          <p className="text-sm text-gx-muted">
            Este flujo aún no tiene pasos. Agrega el primero abajo.
          </p>
        ) : (
          steps.map((step, index) => (
            <StepCard
              key={step.id}
              flowId={flow.id}
              step={step}
              index={index}
              total={steps.length}
            />
          ))
        )}
      </div>

      <section className="gx-panel p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Agregar paso
        </h2>
        <p className="mt-1 text-sm text-gx-muted">
          Cada paso lleva texto, una o varias imágenes o videos, o texto junto
          con los archivos.
        </p>
        <form action={createAction} className="mt-4 grid gap-3">
          <input type="hidden" name="flowId" value={flow.id} />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-gx-ink">Texto del mensaje</span>
            <textarea
              name="bodyText"
              rows={4}
              maxLength={4096}
              className="gx-input min-h-[6rem]"
              placeholder="Ej. Hola, el adelanto por Yape es S/ 20…"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-gx-ink">Imágenes o videos</span>
            <input
              type="file"
              name="media"
              multiple
              accept={FILE_ACCEPT}
              className={FILE_INPUT_CLASS}
            />
            <span className="text-xs text-gx-muted">
              Puedes elegir varios a la vez. Cada imagen hasta 5 MB. Cada video
              hasta 16 MB.
            </span>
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
          <div>
            <button
              type="submit"
              disabled={createPending}
              className="gx-btn-primary"
            >
              {createPending ? "Agregando…" : "Agregar paso"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
