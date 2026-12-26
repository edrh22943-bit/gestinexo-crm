"use client";

import { useActionState } from "react";
import {
  bindWhatsAppConnectionAction,
  type WhatsAppActionState,
} from "@/app/(dashboard)/whatsapp/actions";

const initial: WhatsAppActionState = {};

export function BindConnectionForm() {
  const [state, action, pending] = useActionState(
    bindWhatsAppConnectionAction,
    initial,
  );

  return (
    <form action={action} className="mt-3">
      <button type="submit" disabled={pending} className="gx-btn-primary">
        {pending ? "Vinculando…" : "Vincular este negocio al número configurado"}
      </button>
      {state.error ? (
        <p className="mt-2 text-sm text-gx-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="mt-2 text-sm text-gx-brand-deep" role="status">
          {state.success}
        </p>
      ) : null}
    </form>
  );
}
