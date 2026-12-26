import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import {
  NEW_PASSWORD_PATH,
  safeRecoveryNextPath,
} from "@/lib/auth/recovery";
import { createClient } from "@/lib/supabase/server";

function appOrigin(request: NextRequest): string {
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  return request.nextUrl.origin;
}

function redirectToApp(request: NextRequest, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, `${appOrigin(request)}/`));
}

/**
 * Exchanges the recovery email token (PKCE `code` or SSR `token_hash`)
 * for a session cookie, then sends the user to set a new password.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const nextPath = safeRecoveryNextPath(params.get("next"));
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const authError = params.get("error") ?? params.get("error_description");

  if (authError) {
    return redirectToApp(request, `${NEW_PASSWORD_PATH}?error=enlace`);
  }

  try {
    const supabase = await createClient();

    if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        type: type as EmailOtpType,
        token_hash: tokenHash,
      });
      if (!error) {
        return redirectToApp(request, nextPath);
      }
    }

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return redirectToApp(request, nextPath);
      }
    }
  } catch {
    return redirectToApp(request, `${NEW_PASSWORD_PATH}?error=enlace`);
  }

  return redirectToApp(request, `${NEW_PASSWORD_PATH}?error=enlace`);
}
