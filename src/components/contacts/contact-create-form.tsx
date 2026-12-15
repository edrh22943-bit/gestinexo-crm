"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  createContactAction,
  type ContactActionState,
} from "@/app/(dashboard)/contacts/actions";

const initial: ContactActionState = {};

export function ContactCreateForm({
  onSuccess,
  embedded = false,
}: {
  onSuccess?: () => void;
  embedded?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    createContactAction,
    initial,
  );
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
          ? "grid gap-3 sm:grid-cols-2"
          : "gx-panel grid gap-3 p-4 shadow-sm sm:grid-cols-2"
      }
    >
      {!embedded ? (
        <h2 className="sm:col-span-2 text-sm font-semibold text-gx-ink">
          Nuevo contacto
        </h2>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Nombre</span>
        <input name="name" required className="gx-input" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Teléfono (E.164)</span>
        <input
          name="phoneE164"
          placeholder="+51987654321"
          className="gx-input"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">DNI / documento</span>
        <input
          name="documentNumber"
          placeholder="12345678"
          maxLength={12}
          className="gx-input"
          autoComplete="off"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Email</span>
        <input name="email" type="email" className="gx-input" />
      </label>
      {state.error ? (
        <p className="sm:col-span-2 text-sm text-gx-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="sm:col-span-2 text-sm text-gx-brand-deep" role="status">
          {state.success}
        </p>
      ) : null}
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="gx-btn-primary">
          {pending ? "Guardando…" : "Crear contacto"}
        </button>
      </div>
    </form>
  );
}
