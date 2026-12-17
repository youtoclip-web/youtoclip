import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { getAppBaseUrl } from "@/lib/app-origin";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!await rateLimit(request, "recovery", 5, 60_000)) return apiError("Too many attempts. Try again later.", 429, "RATE_LIMITED");
  const body = await readJson<{ email: string }>(request, 16 * 1024);
  const email = body?.email?.trim();
  if (!email || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) return apiError("Enter a valid email address.");
  if (!await rateLimit(request, "recovery-email", 3, 15 * 60_000, email)) return apiError("Too many attempts. Try again later.", 429, "RATE_LIMITED");
  const supabase = await createSupabaseServerClient();
  if (!supabase) return apiError("Supabase is not configured.", 503, "SUPABASE_NOT_CONFIGURED");
  const appBaseUrl = getAppBaseUrl();
  if (!appBaseUrl) return apiError("Password recovery is not configured for this deployment.", 503, "APP_URL_NOT_CONFIGURED");
  const redirectTo = new URL("/auth/callback", appBaseUrl);
  redirectTo.searchParams.set("next", "/reset-password");
  try {
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo.toString() });
  } catch {
    // Account lookup results are intentionally not returned.
  }
  return apiSuccess({ message: "If the account exists, a password recovery link will be sent." });
}
