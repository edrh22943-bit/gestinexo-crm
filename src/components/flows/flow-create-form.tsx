"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  createFlowAction,
  type FlowActionState,
} from "@/app/(dashboard)/flows/actions";

const initial: FlowActionState = {};

export function FlowCreateForm({
  onSuccess,
  embedded = false,
}: {
  onSuccess?: () => void;
  embedded?: boolean;
}) {
  const [state, formAction, pending] = useActionState(createFlowAction, initial);
  const notified = useRef<string | null>(null);

  useEffect(() => {
    if (state.success && state.success !== notified.current) {
      notified.current = state.success;
      onSuccess?.();
    }
  }, [state.success, onSuccess]);

  return (
    <form
      action={formAction}
      className={
        embedded
          ? "grid gap-3"
          : "gx-panel grid gap-3 p-4 shadow-sm"
      }
    >
      {!embedded ? (
        <h2 className="text-sm font-semibold text-gx-ink">Nuevo flujo</h2>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Nombre del flujo</span>
        <input
          name="name"
          required
          maxLength={120}
          placeholder="Ej. Pedir adelanto Yape"
          className="gx-input"
        />
      </label>
      {state.error ? (
        <p className="text-sm text-gx-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      <div>
        <button type="submit" disabled={pending} className="gx-btn-primary">
          {pending ? "Creando…" : "Crear flujo"}
        </button>
      </div>
    </form>
  );
}
