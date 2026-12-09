"use server";

import { redirect } from "next/navigation";
import { toUserFacingAuthError } from "@/lib/auth/errors";
import { createClient } from "@/lib/supabase/server";
import { bootstrapTenantForUser } from "@/lib/tenant/bootstrap";

export type AuthActionState = {
  error?: string;
  success?: string;
};

export async function loginAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/dashboard");

  if (!email || !password) {
    return { error: "Email y contraseña son obligatorios" };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      if (/fetch failed|failed to fetch|enotfound|econnrefused/i.test(error.message)) {
        return { error: toUserFacingAuthError(error) };
      }
      return { error: "Credenciales inválidas" };
    }
  } catch (e) {
    return { error: toUserFacingAuthError(e) };
  }

  redirect(next.startsWith("/") ? next : "/dashboard");
}

export async function registerAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("fullName") ?? "").trim();
  const organizationName = String(formData.get("organizationName") ?? "").trim();
  const businessName = String(formData.get("businessName") ?? "").trim();

  if (!email || !password || !fullName || !organizationName || !businessName) {
    return { error: "Completa todos los campos" };
  }
  if (password.length < 8) {
    return { error: "La contraseña debe tener al menos 8 caracteres" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });

    if (error) {
      return { error: toUserFacingAuthError(error) };
    }

    const authUserId = data.user?.id;
    if (!authUserId) {
      return {
        error:
          "No se pudo crear el usuario. Revisa Auth en el dashboard de Supabase (email confirm / URL site).",
      };
    }

    try {
      // Service-role bootstrap works even when email confirmation delays the session.
      await bootstrapTenantForUser({
        authUserId,
        email,
        fullName,
        organizationName,
        businessName,
      });
    } catch (e) {
      return { error: toUserFacingAuthError(e) };
    }

    if (!data.session) {
      return {
        success:
          "Cuenta creada. Confirma tu email y luego inicia sesión para entrar al CRM.",
      };
    }
  } catch (e) {
    return { error: toUserFacingAuthError(e) };
  }

  redirect("/dashboard");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
