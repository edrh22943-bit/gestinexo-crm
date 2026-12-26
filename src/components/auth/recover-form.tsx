"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  requestPasswordResetAction,
  type AuthActionState,
} from "@/app/(auth)/actions";

const initial: AuthActionState = {};

export function RecoverForm() {
  const [state, formAction, pending] = useActionState(
    requestPasswordResetAction,
    initial,
  );

  return (
    <form action={formAction} className="flex w-full flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="gx-input"
        />
      </label>
      {state.error ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p
          className="rounded-lg border border-teal-200 bg-gx-brand-soft px-3 py-2 text-sm text-gx-brand-deep"
          role="status"
        >
          {state.success}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="gx-btn-primary mt-1">
        {pending ? "Enviando…" : "Enviar enlace"}
      </button>
      <p className="text-center text-sm text-gx-muted">
        ¿Recordaste tu contraseña?{" "}
        <Link
          href="/login"
          className="font-semibold text-gx-brand-deep underline-offset-2 hover:underline"
        >
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}
