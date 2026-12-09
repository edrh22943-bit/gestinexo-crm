"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction, type AuthActionState } from "@/app/(auth)/actions";

const initial: AuthActionState = {};

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerAction, initial);

  return (
    <form action={formAction} className="flex w-full flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Nombre completo</span>
        <input
          name="fullName"
          type="text"
          required
          autoComplete="name"
          className="gx-input"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Organización</span>
          <input
            name="organizationName"
            type="text"
            required
            className="gx-input"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gx-ink">Negocio</span>
          <input name="businessName" type="text" required className="gx-input" />
        </label>
      </div>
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
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Contraseña</span>
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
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
        {pending ? "Creando cuenta…" : "Crear cuenta"}
      </button>
      <p className="text-center text-sm text-gx-muted">
        ¿Ya tienes cuenta?{" "}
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
