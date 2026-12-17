import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimitDecision } from "@/lib/rate-limit";
import { authRateLimitError } from "@/lib/auth-rate-limit";
import { logAuthFailure, safeAuthFailure } from "@/lib/auth-errors";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import { phoneDigest } from "@/lib/security";
import { normalizePhoneNumber } from "@/lib/phone-number";
import { getAppBaseUrl } from "@/lib/app-origin";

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
    const globalLimitError = authRateLimitError(
      await rateLimitDecision(request, "signup-otp-resend", 3, 60_000),
      "signup-otp-resend-ip",
    );
    if (globalLimitError) return globalLimitError;
    const emailLimitError = authRateLimitError(
      await rateLimitDecision(request, "signup-otp-resend-email", 3, 15 * 60_000, email),
      "signup-otp-resend-email",
    );
    if (emailLimitError) return emailLimitError;
    const appBaseUrl = getAppBaseUrl();
    if (!appBaseUrl) return apiError("The application URL is not configured for email verification.", 503, "APP_URL_NOT_CONFIGURED");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: new URL("/auth/callback", appBaseUrl).toString() },
      });
      if (error) {
        logAuthFailure("auth_email_otp_resend_failed", error);
        const safe = safeAuthFailure(error, "send-email-otp");
        return apiError(safe.message, safe.status, safe.code);
      }
      return apiSuccess({
        message: "Supabase accepted the request to send a new confirmation code to your email address.",
        emailOtpRequested: true,
      });
    } catch (error) {
      logAuthFailure("auth_email_otp_resend_failed", error);
      const safe = safeAuthFailure(error, "send-email-otp");
      return apiError(safe.message, safe.status, safe.code);
    }
  }

  if (body.action !== "verify" || !/^\d{6}$/.test(body.token || "")) return apiError("Enter the 6-digit code from your email.");
  const globalVerifyLimitError = authRateLimitError(
    await rateLimitDecision(request, "signup-otp-verify", 10, 60_000),
    "signup-otp-verify-ip",
  );
  if (globalVerifyLimitError) return globalVerifyLimitError;
  const emailVerifyLimitError = authRateLimitError(
    await rateLimitDecision(request, "signup-otp-verify-email", 8, 15 * 60_000, email),
    "signup-otp-verify-email",
  );
  if (emailVerifyLimitError) return emailVerifyLimitError;
  const verification = await supabase.auth.verifyOtp({ email, token: body.token!, type: "signup" }).then(
    (result) => ({ result }),
    (cause: unknown) => ({ cause }),
  );
  if ("cause" in verification) {
    const cause = verification.cause;
    logAuthFailure("auth_email_otp_verification_failed", cause);
    return apiError("Email confirmation is temporarily unavailable. Please try again.", 503, "OTP_VERIFICATION_UNAVAILABLE");
  }
  const { data, error } = verification.result;
  if (error) {
    logAuthFailure("auth_email_otp_verification_failed", error);
    return apiError("That confirmation code is invalid or expired. Request a new code and try again.", 400, "OTP_INVALID");
  }
  if (!data.user || data.user.email?.toLowerCase() !== email.toLowerCase()) {
    return apiError("The email could not be confirmed for this account.", 400, "OTP_INVALID");
  }

  const phone = typeof data.user.app_metadata?.trial_phone_e164 === "string"
    ? normalizePhoneNumber(data.user.app_metadata.trial_phone_e164)
    : null;
  if (!phone) {
    return apiError("Email verified, but the trial phone details are unavailable. You can still sign in.", 409, "TRIAL_PHONE_UNAVAILABLE");
  }
  if (!serverEnv.phoneHashSecret) {
    return apiError("Email verified, but free-trial eligibility is not configured. You can still sign in.", 503, "TRIAL_SETUP_PENDING");
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return apiError("Email verified, but free-trial setup is unavailable. You can still sign in.", 503, "TRIAL_SETUP_PENDING");
  const { error: claimError } = await admin.rpc("confirm_phone_and_claim_trial", {
    p_user_id: data.user.id,
    p_phone_digest: phoneDigest(phone, serverEnv.phoneHashSecret),
  });
  if (claimError) {
    return apiError(
      claimError.code === "23505"
        ? "Email verified, but this phone number is not eligible for another free trial. You can still sign in."
        : "Email verified, but free-trial setup is unavailable. You can still sign in.",
      claimError.code === "23505" ? 409 : 503,
      claimError.code === "23505" ? "TRIAL_ALREADY_CLAIMED" : "TRIAL_SETUP_PENDING",
    );
  }
  return apiSuccess({ message: "Email verified. Your free-trial workspace is ready.", redirect: "/dashboard" });
}
