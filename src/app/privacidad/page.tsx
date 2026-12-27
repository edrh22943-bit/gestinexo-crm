import type { Metadata } from "next";
import Link from "next/link";
import { PublicLegalShell } from "@/components/legal/public-legal-shell";

export const metadata: Metadata = {
  title: "Política de privacidad · Gestinexo",
  description:
    "Cómo Gestinexo trata mensajes de WhatsApp, teléfono, nombre y pedidos.",
};

export default function PrivacidadPage() {
  return (
    <PublicLegalShell title="Política de privacidad">
      <p>
        Esta política explica, de forma sencilla, cómo Gestinexo trata los datos
        de las personas que escriben por WhatsApp al negocio o cuyos datos el
        negocio registra en el CRM.
      </p>

      <section>
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Qué datos se tratan
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>
            <strong>Mensajes de WhatsApp:</strong> el texto y el contenido de la
            conversación que llega al número del negocio.
          </li>
          <li>
            <strong>Teléfono:</strong> el número de WhatsApp de la persona que
            escribe o del contacto registrado.
          </li>
          <li>
            <strong>Nombre:</strong> el nombre que aparece en el chat o el que
            el negocio guarda en el contacto.
          </li>
          <li>
            <strong>Pedidos:</strong> datos de la venta o el pedido asociados a
            esa conversación, como el seguimiento comercial y el estado del
            pedido.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Para qué se usan
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Recibir y responder mensajes de WhatsApp del negocio.</li>
          <li>Identificar a la persona que escribe.</li>
          <li>Dar seguimiento a pedidos y a la atención comercial.</li>
          <li>
            Guardar el historial necesario para que el negocio pueda atender el
            mismo chat más adelante.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="font-display text-lg font-semibold text-gx-ink">
          Cómo pedir acceso o borrado
        </h2>
        <p className="mt-3">
          Para pedir acceso a tus datos, una corrección o el borrado, escribe
          por el mismo chat de WhatsApp del negocio. Indica tu número de
          teléfono y si quieres ver tus datos o eliminarlos.
        </p>
        <p className="mt-3">
          Las instrucciones de eliminación están también en{" "}
          <Link
            href="/eliminacion-datos"
            className="font-semibold text-gx-brand underline-offset-2 hover:underline"
          >
            /eliminacion-datos
          </Link>
          .
        </p>
      </section>
    </PublicLegalShell>
  );
}
