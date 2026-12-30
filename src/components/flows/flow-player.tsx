"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { FlowStepView } from "@/lib/flows/views";
import { CopyMessageButton } from "./copy-message-button";
import { StepMediaPreview } from "./step-media-preview";

export type FlowPlayerContext = {
  flowId: string;
  flowName: string;
  contactName?: string | null;
  contactPhone?: string | null;
  leadTitle?: string | null;
  backHref: string;
  backLabel: string;
};

export function FlowPlayer({
  context,
  steps,
}: {
  context: FlowPlayerContext;
  steps: FlowStepView[];
}) {
  const [index, setIndex] = useState(0);
  const step = steps[index] ?? null;
  const total = steps.length;

  const progressLabel = useMemo(() => {
    if (total === 0) return "Sin pasos";
    return `Paso ${index + 1} de ${total}`;
  }, [index, total]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={context.backHref}
          className="gx-btn-secondary px-3 py-1.5 text-xs"
        >
          ← {context.backLabel}
        </Link>
        <Link
          href={`/flows/${context.flowId}`}
          className="gx-btn-secondary px-3 py-1.5 text-xs"
        >
          Editar flujo
        </Link>
      </div>

      <div className="gx-panel p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
          Usar flujo
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-gx-ink">
          {context.flowName}
        </h1>
        {context.leadTitle || context.contactName ? (
          <p className="mt-2 text-sm text-gx-muted">
            {context.leadTitle ? `Oportunidad: ${context.leadTitle}` : null}
            {context.leadTitle && context.contactName ? " · " : null}
            {context.contactName ? `Contacto: ${context.contactName}` : null}
            {context.contactPhone ? ` · ${context.contactPhone}` : null}
          </p>
        ) : (
          <p className="mt-2 text-sm text-gx-muted">
            Recorre los pasos, copia el texto y adjunta las imágenes o videos en
            WhatsApp. El CRM todavía no envía mensajes.
          </p>
        )}
      </div>

      {total === 0 ? (
        <div className="gx-panel p-5">
          <p className="text-sm text-gx-muted">
            Este flujo no tiene pasos. Edítalo para agregar mensajes.
          </p>
        </div>
      ) : step ? (
        <article className="gx-panel p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gx-brand">
            {progressLabel}
          </p>

          {step.bodyText ? (
            <p className="mt-4 whitespace-pre-wrap text-base leading-relaxed text-gx-ink">
              {step.bodyText}
            </p>
          ) : (
            <p className="mt-4 text-sm text-gx-muted">
              Este paso no tiene texto; usa el archivo.
            </p>
          )}

          <div className="mt-4 grid gap-4">
            {(step.media?.length
              ? step.media
              : step.mediaKind
                ? [
                    {
                      id: step.id,
                      kind: step.mediaKind,
                      url: step.mediaUrl,
                      mime: step.mediaMime,
                    },
                  ]
                : []
            ).map((item, mediaIndex, list) => (
              <div key={item.id} className="grid gap-2">
                {list.length > 1 ? (
                  <p className="text-xs font-medium text-gx-muted">
                    Archivo {mediaIndex + 1} de {list.length}
                  </p>
                ) : null}
                <StepMediaPreview
                  kind={item.kind}
                  url={item.url}
                  mime={item.mime}
                />
                {item.url ? (
                  <p>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium text-gx-brand-deep hover:underline"
                    >
                      Abrir o descargar{" "}
                      {item.kind === "video" ? "el video" : "la imagen"}
                    </a>
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <CopyMessageButton text={step.bodyText} />
            <button
              type="button"
              className="gx-btn-secondary"
              disabled={index === 0}
              onClick={() => setIndex((v) => Math.max(0, v - 1))}
            >
              Anterior
            </button>
            <button
              type="button"
              className="gx-btn-secondary"
              disabled={index >= total - 1}
              onClick={() => setIndex((v) => Math.min(total - 1, v + 1))}
            >
              Siguiente
            </button>
          </div>
        </article>
      ) : null}

      {total > 1 ? (
        <ol className="flex flex-wrap gap-2">
          {steps.map((item, i) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  i === index
                    ? "bg-gx-brand text-white"
                    : "border border-gx-line bg-white text-gx-ink"
                }`}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
