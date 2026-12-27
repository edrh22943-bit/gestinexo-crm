import type { Metadata } from "next";
import Link from "next/link";
import { PublicLegalShell } from "@/components/legal/public-legal-shell";

export const metadata: Metadata = {
  title: "Eliminación de datos · Gestinexo",
  description:
    "Cómo solicitar la eliminación de datos tratados por Gestinexo.",
};

export default function EliminacionDatosPage() {
  return (
    <PublicLegalShell title="Eliminación de datos">
      <p>
        Si escribiste por WhatsApp al negocio o tus datos quedaron registrados
        en Gestinexo, puedes pedir que se eliminen. Esta página es pública: no
        hace falta crear una cuenta ni iniciar sesión.
      </p>

      <section>
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Cómo solicitar la eliminación
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>
            Abre el mismo chat de WhatsApp del negocio con el que hablaste.
          </li>
          <li>
            Escribe que quieres eliminar tus datos. Incluye el número de
            teléfono de ese chat.
          </li>
          <li>
            Si también quieres borrar el nombre, los mensajes o los datos del
            pedido, dilo en el mismo mensaje.
          </li>
          <li>
            El negocio revisará la solicitud y eliminará en Gestinexo los datos
            asociados a esa conversación cuando corresponda.
          </li>
        </ol>
      </section>

      <section>
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Qué datos se pueden eliminar
        </h2>
        <p className="mt-3">
          La solicitud puede incluir mensajes de WhatsApp, teléfono, nombre y
          datos de pedidos vinculados a esa persona. Más detalle sobre el
          tratamiento está en{" "}
          <Link
            href="/privacidad"
            className="font-semibold text-gx-brand underline-offset-2 hover:underline"
          >
            /privacidad
          </Link>
          .
        </p>
      </section>

      <section>
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Canal de la solicitud
        </h2>
        <p className="mt-3">
          Las solicitudes se hacen por el mismo chat de WhatsApp del negocio. No
          hace falta otro formulario ni iniciar sesión en el CRM.
        </p>
      </section>
    </PublicLegalShell>
  );
}
