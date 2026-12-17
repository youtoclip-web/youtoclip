import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabasePublicConfig, publicEnv } from "@/lib/env";
import { isAllowedApiOrigin } from "@/lib/app-origin";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/") && request.method !== "GET" && request.nextUrl.pathname !== "/api/payments/webhook") {
    const origin = request.headers.get("origin");
    const allowed = isAllowedApiOrigin(origin, {
      configuredAppUrl: publicEnv.appUrl,
      vercelUrl: process.env.VERCEL === "1" ? process.env.VERCEL_URL : undefined,
      production: process.env.NODE_ENV === "production",
    });
    if (!allowed) return NextResponse.json({ error: { code: "ORIGIN_REJECTED", message: "Request origin is not allowed." } }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  if (!hasSupabasePublicConfig()) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(publicEnv.supabaseUrl!, publicEnv.supabasePublishableKey!, {
    cookieOptions: supabaseCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items, headers) {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
