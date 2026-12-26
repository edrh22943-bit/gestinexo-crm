import Link from "next/link";
import { redirect } from "next/navigation";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";
import { getAuthUser } from "@/lib/auth/session";
import { recoveryCallbackSearch } from "@/lib/auth/recovery";

export const instant = false;

export default async function NewPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{
    code?: string;
    token_hash?: string;
    type?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const callback = recoveryCallbackSearch({
    code: params.code,
    tokenHash: params.token_hash,
    type: params.type,
  });
  if (callback) {
    redirect(callback);
  }

  let hasSession = false;
  try {
    hasSession = Boolean(await getAuthUser());
  } catch {
    hasSession = false;
  }
  if (params.error) {
    hasSession = false;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gx-ink">
          Nueva contraseña
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Elige una contraseña nueva para tu cuenta.
        </p>
      </div>
      {hasSession ? (
        <UpdatePasswordForm />
      ) : (
        <div className="flex flex-col gap-4">
          <p
            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
            role="alert"
          >
            El enlace no es válido o ya expiró. Pide uno nuevo para continuar.
          </p>
          <Link href="/recuperar-contrasena" className="gx-btn-primary mt-1">
            Pedir un enlace nuevo
          </Link>
          <p className="text-center text-sm text-gx-muted">
            <Link
              href="/login"
              className="font-semibold text-gx-brand-deep underline-offset-2 hover:underline"
            >
              Volver a iniciar sesión
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
