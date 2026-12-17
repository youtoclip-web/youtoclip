import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimitDecision } from "@/lib/rate-limit";
import { authRateLimitError } from "@/lib/auth-rate-limit";
import { normalizePhoneNumber } from "@/lib/phone-number";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppBaseUrl } from "@/lib/app-origin";
import { isExistingEmailError, logAuthFailure, safeAuthFailure } from "@/lib/auth-errors";

export const runtime = "nodejs";

function requestFailure(error: unknown, operation: "create-user" | "send-email-otp") {
  logAuthFailure(operation === "create-user" ? "auth_signup_user_creation_failed" : "auth_signup_email_otp_failed", error);
  const safe = safeAuthFailure(error, operation);
  return apiError(safe.message, safe.status, safe.code);
}

async function requestSignupOtp(supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, email: string, emailRedirectTo: string) {
  try {
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo } });
    if (error) return requestFailure(error, "send-email-otp");
    return null;
  } catch (error) {
    return requestFailure(error, "send-email-otp");
  }
}

export async function POST(request: NextRequest) {
  const globalLimitError = authRateLimitError(
    await rateLimitDecision(request, "signup", 5, 60_000),
    "signup-ip",
  );
  if (globalLimitError) return globalLimitError;

  const body = await readJson<{ email: string; password: string; phone: string }>(request, 16 * 1024);
  const email = body?.email?.trim();
  const phone = typeof body?.phone === "string" ? normalizePhoneNumber(body.phone) : null;
  if (
    !email ||
    email.length > 254 ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    !body?.password ||
    body.password.length < 10 ||
    body.password.length > 128 ||
    !phone
  ) {
    return apiError("Enter a valid email, a password of 10 to 128 characters, and a valid Indian or international mobile number.");
  }

  const emailLimitError = authRateLimitError(
    await rateLimitDecision(request, "signup-email", 3, 15 * 60_000, email),
    "signup-email",
  );
  if (emailLimitError) return emailLimitError;

  let supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  let admin: ReturnType<typeof createSupabaseAdminClient>;
  try {
    supabase = await createSupabaseServerClient();
    admin = createSupabaseAdminClient();
  } catch (error) {
    logAuthFailure("auth_signup_client_initialization_failed", error);
    return apiError("Supabase account setup is temporarily unavailable.", 503, "SUPABASE_NOT_CONFIGURED");
  }
  if (!supabase || !admin) {
    console.error(JSON.stringify({ event: "auth_signup_clients_unavailable" }));
    return apiError("Supabase server-side account setup is not configured for this project.", 503, "SUPABASE_NOT_CONFIGURED");
  }
  const appBaseUrl = getAppBaseUrl();
  if (!appBaseUrl) return apiError("The application URL is not configured for email verification.", 503, "APP_URL_NOT_CONFIGURED");
  const emailRedirectTo = new URL("/auth/callback", appBaseUrl).toString();

  let created = false;
  try {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: body.password,
      email_confirm: false,
      app_metadata: { trial_phone_e164: phone },
    });

    if (error) {
      if (!isExistingEmailError(error)) return requestFailure(error, "create-user");
      created = false;
      console.info(JSON.stringify({ event: "auth_signup_existing_account_otp_retry" }));
    } else if (data.user) {
      created = true;
    } else {
      const failure = new Error("Supabase Admin returned no user and no error.");
      failure.name = "SupabaseAdminEmptyUserResponse";
      return requestFailure(failure, "create-user");
    }
  } catch (error) {
    return requestFailure(error, "create-user");
  }

  const otpError = await requestSignupOtp(supabase, email, emailRedirectTo);
  if (otpError) return otpError;

  console.info(JSON.stringify({
    event: "auth_signup_email_otp_accepted",
    account_created: created,
  }));
  return apiSuccess({
    message: "Supabase accepted the request to send a six-digit confirmation code to your email address. Check your inbox and spam folder.",
    emailOtpRequested: true,
  }, created ? 201 : 200);
}
