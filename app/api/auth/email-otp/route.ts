import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

function validEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(request: NextRequest) {
  const body = await readJson<{ action?: "send" | "verify"; email: string; token?: string }>(request);
  if (!body) return apiError("Enter a valid email address.");
  const email = body.email?.trim();
  if (!email || !validEmail(email)) return apiError("Enter a valid email address.");

  const verify = body.action === "verify";
  if (body.action !== "send" && !verify) return apiError("Choose whether to send or verify a sign-in code.");
  if (verify && !/^\d{6}$/.test(body.token || "")) return apiError("Enter the 6-digit code from your email.");

  const action = verify ? "login-otp-verify" : "login-otp-send";
  if (!await rateLimit(request, action, verify ? 10 : 4, 60_000)) return apiError("Too many code requests. Try again shortly.", 429, "RATE_LIMITED");
  const supabase = await createSupabaseServerClient();
  if (!supabase) return apiError("Supabase public URL and publishable key are not configured.", 503, "SUPABASE_NOT_CONFIGURED");

  if (!verify) {
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (error) return apiError("A sign-in code could not be sent. Check the address or try again shortly.", 400, "OTP_SEND_FAILED");
    return apiSuccess({ message: "If that email has an account, a sign-in code has been sent." });
  }

  const { error } = await supabase.auth.verifyOtp({ email, token: body.token!, type: "email" });
  if (error) return apiError("That sign-in code is invalid or expired. Request a new code and try again.", 400, "OTP_INVALID");
  return apiSuccess({ message: "Signed in.", redirect: "/dashboard" });
}
