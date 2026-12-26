import { RecoverForm } from "@/components/auth/recover-form";

export const instant = false;

export default function RecoverPasswordPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gx-ink">
          Recuperar contraseña
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Escribe el email de tu cuenta. Te enviaremos un enlace para crear una
          nueva contraseña.
        </p>
      </div>
      <RecoverForm />
    </div>
  );
}
