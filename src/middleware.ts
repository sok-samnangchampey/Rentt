import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDemoModeEnabled, isSupabaseConfigured } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public health-check endpoint (returns no user data)
  if (pathname === "/api/health" || pathname.startsWith("/api/health/")) {
    return NextResponse.next();
  }

  // Allow public Privacy Policy page (required for Google OAuth consent screen)
  if (pathname === "/privacy" || pathname.startsWith("/privacy/")) {
    return NextResponse.next();
  }

  // Allow cron endpoint (protected by CRON_SECRET header inside route handler)
  if (pathname.startsWith("/api/cron/")) {
    return NextResponse.next();
  }

  // Allow Supabase Auth PKCE callback route
  if (pathname === "/auth/callback") {
    return NextResponse.next();
  }

  // Optional local preview mode when explicitly opted in and Supabase isn't configured yet
  if (isDemoModeEnabled()) {
    return NextResponse.next();
  }

  // If Supabase env vars are not yet filled in, direct user to /login setup notice
  if (!isSupabaseConfigured()) {
    if (pathname !== "/login") {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options?: CookieOptions;
          }>
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLoginRoute = pathname === "/login";
  const isResetPasswordRoute = pathname === "/reset-password";
  const isPublicAuthRoute = isLoginRoute || isResetPasswordRoute;
  const isApiRoute = pathname.startsWith("/api/");

  if (!user && !isPublicAuthRoute) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && isLoginRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Protect all routes except static assets, Next.js internals, favicon, and /api/health.
     */
    "/((?!_next/static|_next/image|favicon.ico|api/health(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
