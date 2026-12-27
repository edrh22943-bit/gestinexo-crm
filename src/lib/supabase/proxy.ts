import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicLegalPath } from "@/lib/auth/public-routes";
import type { Database } from "@/types/database";

/**
 * Refreshes the Supabase auth session cookies on each matched request.
 * Used from `src/proxy.ts` (Next.js 16 Proxy convention).
 */
export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Meta y visitantes anónimos deben poder abrir estas URLs sin sesión.
  if (isPublicLegalPath(pathname)) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // getUser validates the JWT with the Auth server (do not use getSession here).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthRoute =
    pathname.startsWith("/login") || pathname.startsWith("/register");
  const isProtectedRoute =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/contacts") ||
    pathname.startsWith("/leads") ||
    pathname.startsWith("/pipeline") ||
    pathname.startsWith("/flows") ||
    pathname.startsWith("/whatsapp");

  if (!user && isProtectedRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // /recuperar-contrasena, /nueva-contrasena and /auth/callback stay public:
  // the email link creates a session before updateUser, so they must not
  // bounce a logged-in recovery session to /dashboard.
  if (user && isAuthRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}
