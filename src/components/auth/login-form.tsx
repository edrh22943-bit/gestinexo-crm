"use client";

import { useActionState } from "react";
import Link from "next/link";
import { loginAction, type AuthActionState } from "@/app/(auth)/actions";

const initial: AuthActionState = {};

export function LoginForm({ nextPath }: { nextPath: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initial);

  return (
    <form action={formAction} className="flex w-full flex-col gap-4">
      <input type="hidden" name="next" value={nextPath} />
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
        <span className="flex items-center justify-between gap-3 font-medium text-gx-ink">
          Contraseña
          <Link
            href="/recuperar-contrasena"
            className="text-xs font-semibold text-gx-brand-deep underline-offset-2 hover:underline"
          >
            Olvidé mi contraseña
          </Link>
        </span>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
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
      <button type="submit" disabled={pending} className="gx-btn-primary mt-1">
        {pending ? "Entrando…" : "Iniciar sesión"}
      </button>
      <p className="text-center text-sm text-gx-muted">
        ¿No tienes cuenta?{" "}
        <Link
          href="/register"
          className="font-semibold text-gx-brand-deep underline-offset-2 hover:underline"
        >
          Regístrate
        </Link>
      </p>
    </form>
  );
}
