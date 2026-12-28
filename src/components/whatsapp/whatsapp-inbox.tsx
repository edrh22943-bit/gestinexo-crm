import Link from "next/link";
import type {
  WhatsAppConnectionRow,
  WhatsAppConversationRow,
} from "@/types/database";
import type { WhatsAppEnvFlags } from "@/lib/whatsapp/env";
import { BindConnectionForm } from "./bind-connection-form";

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center justify-between gap-3 text-sm">
      <span className="text-gx-ink">{label}</span>
      <span className={ok ? "font-medium text-gx-brand-deep" : "text-gx-muted"}>
        {ok ? "Configurado" : "Falta"}
      </span>
    </li>
  );
}

function formatWhen(value: string | null): string {
  if (!value) return "Sin mensajes";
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

export function WhatsAppInbox({
  conversations,
  connection,
  flags,
  phoneNumberIdConfigured,
  schemaMissing,
  schemaMessage,
  loadError,
}: {
  conversations: WhatsAppConversationRow[];
  connection: WhatsAppConnectionRow | null;
  flags: WhatsAppEnvFlags;
  phoneNumberIdConfigured: boolean;
  schemaMissing: boolean;
  schemaMessage: string;
  loadError: string | null;
}) {
  const readyToReceive =
    flags.verifyTokenConfigured && Boolean(connection) && !schemaMissing;
  const readyToSend =
    flags.accessTokenConfigured && flags.phoneNumberIdConfigured;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-gx-ink">
          WhatsApp
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Conversaciones que llegan por WhatsApp Cloud API. El CRM lee cada
          mensaje y responde según la venta. Si el cliente no contesta, envía
          un recordatorio. El webhook de Meta necesita una URL pública HTTPS,
          no localhost.
        </p>
      </div>

      {schemaMissing ? (
        <p
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          role="alert"
        >
          {schemaMessage}
        </p>
      ) : loadError ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {loadError}
        </p>
      ) : null}

      <section className="gx-panel p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Estado de la conexión
        </h2>
        <p className="mt-1 text-sm text-gx-muted">
          Las claves viven solo en el servidor. Aquí se indica si están
          presentes, nunca su valor.
        </p>
        <ul className="mt-4 grid gap-2">
          <Flag ok={flags.verifyTokenConfigured} label="Token de verificación" />
          <Flag ok={flags.appSecretConfigured} label="Secreto de la app (firma)" />
          <Flag ok={flags.accessTokenConfigured} label="Token de acceso" />
          <Flag
            ok={flags.phoneNumberIdConfigured}
            label="ID del número de teléfono"
          />
          <li className="flex items-center justify-between gap-3 text-sm">
            <span className="text-gx-ink">Número vinculado a este negocio</span>
            <span
              className={
                connection ? "font-medium text-gx-brand-deep" : "text-gx-muted"
              }
            >
              {connection ? "Sí" : "No"}
            </span>
          </li>
        </ul>
        <p className="mt-4 text-sm text-gx-muted">
          Ruta del webhook:{" "}
          <code className="rounded bg-gx-surface px-1.5 py-0.5 text-gx-ink">
            /api/webhooks/whatsapp
          </code>
        </p>
        <p className="mt-2 text-sm">
          Recibir:{" "}
          <strong>{readyToReceive ? "listo en cuanto Meta apunte a una URL pública" : "pendiente"}</strong>
          {" · "}
          Enviar: <strong>{readyToSend ? "configurado" : "pendiente"}</strong>
        </p>
        {!connection && phoneNumberIdConfigured && !schemaMissing ? (
          <BindConnectionForm />
        ) : null}
      </section>

      <section className="gx-panel overflow-hidden">
        <div className="border-b border-gx-line px-4 py-3">
          <h2 className="font-display text-lg font-semibold text-gx-ink">
            Conversaciones
          </h2>
        </div>
        {conversations.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-gx-muted">
            Aún no hay conversaciones. Cuando llegue un mensaje de WhatsApp,
            aparecerá aquí.
          </p>
        ) : (
          <ul>
            {conversations.map((conversation) => (
              <li key={conversation.id} className="border-b border-gx-line last:border-0">
                <Link
                  href={`/whatsapp/${conversation.id}`}
                  className="flex flex-col gap-1 px-4 py-3 hover:bg-gx-brand-soft/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gx-ink">
                      {conversation.customer_name ||
                        conversation.customer_phone_e164 ||
                        conversation.customer_wa_id}
                    </p>
                    <p className="truncate text-sm text-gx-muted">
                      {conversation.last_message_preview || "Sin texto"}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs text-gx-muted">
                    {formatWhen(conversation.last_message_at)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
