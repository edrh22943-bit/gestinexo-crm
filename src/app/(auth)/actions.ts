"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { formatRegisterError, toUserFacingAuthError } from "@/lib/auth/errors";
import {
  isValidEmail,
  PASSWORD_RESET_SENT_MESSAGE,
  passwordResetRedirectTo,
  toUserFacingPasswordResetError,
  validateNewPassword,
} from "@/lib/auth/recovery";
import { getPublicSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { bootstrapTenantForUser } from "@/lib/tenant/bootstrap";

export type AuthActionState = {
  error?: string;
  success?: string;
};

async function requestOrigin(): Promise<string | undefined> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return undefined;
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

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
      if (
        /fetch failed|failed to fetch|enotfound|econnrefused|email not confirmed/i.test(
          error.message,
        )
      ) {
        return { error: formatRegisterError("auth", error) };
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

  let authUserId: string | undefined;
  let hasSession = false;

  try {
    // Structural only: missing env, bad URL, suspicious ref length / REF mismatch.
    // No dns.lookup preflight — Windows Node can ENOTFOUND while HTTP Auth works.
    getPublicSupabaseEnv();
  } catch (e) {
    return { error: formatRegisterError("env", e) };
  }

  try {
    const origin = await requestOrigin();
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        // Does not disable email confirm; only sets where the confirm link returns.
        ...(origin ? { emailRedirectTo: `${origin}/login` } : {}),
      },
    });

    if (error) {
      return { error: formatRegisterError("auth", error) };
    }

    authUserId = data.user?.id;
    hasSession = Boolean(data.session);
    if (!authUserId) {
      return {
        error:
          "Auth: no se pudo crear el usuario. Revisa Authentication → Providers (Email) y URL Configuration en el dashboard.",
      };
    }
  } catch (e) {
    return { error: formatRegisterError("auth", e) };
  }

  try {
    // Service-role RPC works even when email confirmation delays the session.
    await bootstrapTenantForUser({
      authUserId,
      email,
      fullName,
      organizationName,
      businessName,
    });
  } catch (e) {
    return {
      error: `${formatRegisterError("bootstrap", e)} Auth ya creó el usuario; no reintentes el mismo email en bucle. Aplica la migración bootstrap_new_tenant si falta, verifica SUPABASE_SERVICE_ROLE_KEY y vuelve a intentar el bootstrap (o usa otro email).`,
    };
  }

  if (!hasSession) {
    return {
      success:
        "Cuenta y negocio creados. Confirma tu email (si Auth lo exige) y luego inicia sesión. No desactivamos la confirmación desde el código.",
    };
  }

  redirect("/dashboard");
}

export async function requestPasswordResetAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();

  if (!email) {
    return { error: "El email es obligatorio" };
  }
  if (!isValidEmail(email)) {
    return { error: "Escribe un email válido" };
  }

  try {
    getPublicSupabaseEnv();
  } catch (e) {
    return { error: formatRegisterError("env", e) };
  }

  try {
    const origin = await requestOrigin();
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      ...(origin ? { redirectTo: passwordResetRedirectTo(origin) } : {}),
    });
    if (error) {
      return { error: toUserFacingPasswordResetError(error) };
    }
  } catch (e) {
    return { error: toUserFacingPasswordResetError(e) };
  }

  return { success: PASSWORD_RESET_SENT_MESSAGE };
}

export async function updatePasswordAction(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const validationError = validateNewPassword(password, confirm);
  if (validationError) {
    return { error: validationError };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return {
        error:
          "El enlace no es válido o ya expiró. Pide uno nuevo desde recuperar contraseña.",
      };
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      return { error: toUserFacingPasswordResetError(error) };
    }
  } catch (e) {
    return { error: toUserFacingPasswordResetError(e) };
  }

  // Outside try/catch: Next.js redirect() throws a special digest.
  redirect("/dashboard");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
