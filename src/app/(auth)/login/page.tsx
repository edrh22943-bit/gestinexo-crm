import { LoginForm } from "@/components/auth/login-form";

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    params.next && params.next.startsWith("/") ? params.next : "/dashboard";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gx-ink">
          Iniciar sesión
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Entra a tu negocio con tu email y contraseña.
        </p>
      </div>
      <LoginForm nextPath={nextPath} />
    </div>
  );
}
