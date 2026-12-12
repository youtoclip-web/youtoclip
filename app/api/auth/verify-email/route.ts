import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { publicEnv } from "@/lib/public-env";

export const runtime = "nodejs";

function validEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(request: NextRequest) {
  const body = await readJson<{ action?: "verify" | "resend"; email: string; token?: string }>(request);
  if (!body) return apiError("Enter a valid email address.");
  const email = body.email?.trim();
  if (!email || !validEmail(email)) return apiError("Enter a valid email address.");

  const supabase = await createSupabaseServerClient();
  if (!supabase) return apiError("Supabase public URL and publishable key are not configured.", 503, "SUPABASE_NOT_CONFIGURED");

  if (body.action === "resend") {
    if (!await rateLimit(request, "signup-otp-resend", 3, 60_000)) return apiError("Too many code requests. Try again shortly.", 429, "RATE_LIMITED");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${publicEnv.appUrl}/auth/callback?next=/dashboard` },
    });
    if (error) return apiError("A new confirmation code could not be sent. Wait briefly and try again.", 429, "OTP_SEND_FAILED");
    return apiSuccess({ message: "A new confirmation code has been sent." });
  }

  if (body.action !== "verify" || !/^\d{6}$/.test(body.token || "")) return apiError("Enter the 6-digit code from your email.");
  if (!await rateLimit(request, "signup-otp-verify", 10, 60_000)) return apiError("Too many verification attempts. Try again shortly.", 429, "RATE_LIMITED");
  const { error } = await supabase.auth.verifyOtp({ email, token: body.token!, type: "signup" });
  if (error) return apiError("That confirmation code is invalid or expired. Request a new code and try again.", 400, "OTP_INVALID");
  return apiSuccess({ message: "Email verified.", redirect: "/dashboard" });
}
