import { RegisterForm } from "@/components/auth/register-form";

export const instant = false;

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const params = await searchParams;
  const noMembership = params.reason === "no_membership";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gx-ink">
          Crear cuenta
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Registra tu organización y negocio en un solo paso.
        </p>
      </div>
      {noMembership ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Tu usuario no tiene un negocio asociado. Completa el registro o pide
          a un admin que te agregue.
        </p>
      ) : null}
      <RegisterForm />
    </div>
  );
}
