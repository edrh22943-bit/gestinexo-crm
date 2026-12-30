"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  sendWhatsAppReplyAction,
  type WhatsAppActionState,
} from "@/app/(dashboard)/whatsapp/actions";
import type {
  WhatsAppConversationRow,
  WhatsAppMessageRow,
} from "@/types/database";

const initial: WhatsAppActionState = {};

function formatWhen(value: string): string {
  try {
    return new Intl.DateTimeFormat("es-PE", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Lima",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function WhatsAppThread({
  conversation,
  messages,
  canSend,
  mediaUrls = {},
  saleHref,
  contactHref,
}: {
  conversation: WhatsAppConversationRow;
  messages: WhatsAppMessageRow[];
  canSend: boolean;
  mediaUrls?: Record<string, string>;
  saleHref?: string | null;
  contactHref?: string | null;
}) {
  const [state, action, pending] = useActionState(
    sendWhatsAppReplyAction,
    initial,
  );

  const title =
    conversation.customer_name ||
    conversation.customer_phone_e164 ||
    conversation.customer_wa_id;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/whatsapp" className="gx-btn-secondary px-3 py-1.5 text-xs">
          ← WhatsApp
        </Link>
      </div>

      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-gx-ink">
          {title}
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          {conversation.customer_phone_e164 || conversation.customer_wa_id}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {contactHref ? (
            <Link href={contactHref} className="gx-btn-secondary px-3 py-1.5 text-xs">
              Ver contacto
            </Link>
          ) : null}
          {saleHref ? (
            <Link href={saleHref} className="gx-btn-secondary px-3 py-1.5 text-xs">
              Ver venta
            </Link>
          ) : null}
        </div>
      </div>

      <section className="gx-panel flex flex-col gap-3 p-4 sm:p-5">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-gx-muted">
            Esta conversación aún no tiene mensajes.
          </p>
        ) : (
          messages.map((message) => {
            const outbound = message.direction === "outbound";
            const internal = message.message_type === "internal";
            return (
              <article
                key={message.id}
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                  internal
                    ? "mx-auto w-full max-w-full border border-amber-200 bg-amber-50 text-amber-950"
                    : outbound
                      ? "ml-auto bg-gx-brand text-white"
                      : "bg-gx-surface text-gx-ink"
                }`}
              >
                {mediaUrls[message.id] ? (
                  // Signed URLs caducan; no pasan por el optimizador de Next.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mediaUrls[message.id]}
                    alt="Pantallazo recibido por WhatsApp"
                    className="mb-2 max-h-80 w-full rounded-xl object-contain"
                  />
                ) : null}
                <p className="whitespace-pre-wrap">
                  {message.body_text || `[${message.message_type}]`}
                </p>
                {!outbound &&
                !internal &&
                message.message_type === "image" ? (
                  <p className="mt-1 text-[11px] text-gx-muted">
                    Pantallazo en revisión. El pago no queda aprobado solo por
                    la imagen.
                  </p>
                ) : null}
                <p
                  className={`mt-1 text-[11px] ${
                    internal
                      ? "text-amber-800"
                      : outbound
                        ? "text-white/80"
                        : "text-gx-muted"
                  }`}
                >
                  {internal
                    ? "Chat interno"
                    : outbound
                      ? "Enviado"
                      : "Recibido"}{" "}
                  · {formatWhen(message.created_at)}
                  {message.status === "failed" ? " · No enviado" : ""}
                </p>
                {message.error_message ? (
                  <p className="mt-1 text-[11px] text-red-100">
                    {message.error_message}
                  </p>
                ) : null}
              </article>
            );
          })
        )}
      </section>

      <section className="gx-panel p-4 sm:p-5">
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Responder
        </h2>
        {!canSend ? (
          <p className="mt-2 text-sm text-gx-muted">
            Para enviar desde el CRM faltan el token de acceso y el ID del
            número en el servidor.
          </p>
        ) : null}
        <form action={action} className="mt-3 grid gap-3">
          <input type="hidden" name="conversationId" value={conversation.id} />
          <textarea
            name="body"
            rows={3}
            maxLength={4096}
            required
            disabled={!canSend || pending}
            className="gx-input min-h-[5rem]"
            placeholder="Escribe la respuesta…"
          />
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
          <div>
            <button
              type="submit"
              disabled={!canSend || pending}
              className="gx-btn-primary"
            >
              {pending ? "Enviando…" : "Enviar"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
