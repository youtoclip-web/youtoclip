import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";
import { phoneDigest } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!await rateLimit(request, "phone-verify", 5, 60_000)) return apiError("Too many verification attempts. Try again later.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;
  const body = await readJson<{ phone: string; code?: string }>(request);
  if (!body || !/^\+[1-9]\d{7,14}$/.test(body.phone)) return apiError("Enter a valid international mobile number.");
  const supabase = await createSupabaseServerClient();
  if (!supabase) return apiError("Supabase is not configured.", 503, "SUPABASE_NOT_CONFIGURED");

  if (!body.code) {
    const { error } = await supabase.auth.updateUser({ phone: body.phone });
    if (error) return apiError("Could not send a verification code. Confirm Supabase phone authentication and SMS settings.", 400, "PHONE_OTP_FAILED");
    return apiSuccess({ message: "A verification code was sent if the phone provider accepted the request." });
  }

  const { data, error } = await supabase.auth.verifyOtp({ phone: body.phone, token: body.code, type: "sms" });
  if (error || !data.user || data.user.id !== auth.user.id || data.user.phone !== body.phone || !data.user.phone_confirmed_at) {
    return apiError("The code was not accepted for this account.", 400, "PHONE_VERIFY_FAILED");
  }
  if (!serverEnv.phoneHashSecret) return apiError("Mobile verification succeeded, but PHONE_HASH_SECRET is not configured so trial eligibility cannot be safely recorded.", 503, "PHONE_HASH_NOT_CONFIGURED");
  const admin = createSupabaseAdminClient();
  if (!admin) return apiError("Supabase server credentials are required to safely claim the trial.", 503, "SUPABASE_NOT_CONFIGURED");
  const digest = phoneDigest(data.user.phone, serverEnv.phoneHashSecret);
  const { error: claimError } = await admin.rpc("confirm_phone_and_claim_trial", { p_user_id: data.user.id, p_phone_digest: digest });
  if (claimError) return apiError("Mobile is verified, but trial eligibility could not be confirmed. Contact support.", 409, "TRIAL_CLAIM_FAILED");
  return apiSuccess({ message: "Mobile verified. Your trial eligibility is recorded.", redirect: "/dashboard" });
}

