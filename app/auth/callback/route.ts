import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAppBaseUrl } from "@/lib/app-origin";

function safeNext(value: string | null, appBaseUrl: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n]/.test(value)) return "/dashboard";
  try {
    const base = new URL(appBaseUrl);
    const target = new URL(value, base);
    return target.origin === base.origin ? `${target.pathname}${target.search}${target.hash}` : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const appBaseUrl = getAppBaseUrl();
  if (!appBaseUrl) return NextResponse.json({ error: "Application URL is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const supabase = await createSupabaseServerClient();
  if (!code || !supabase) return NextResponse.redirect(new URL("/login?error=confirmation", appBaseUrl));
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/login?error=confirmation", appBaseUrl));
    return NextResponse.redirect(new URL(safeNext(url.searchParams.get("next"), appBaseUrl), appBaseUrl));
  } catch {
    return NextResponse.redirect(new URL("/login?error=confirmation", appBaseUrl));
  }
}
