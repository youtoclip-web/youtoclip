import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const isFactorId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export async function GET(request: NextRequest) {
  if (!await rateLimit(request, "mfa-list", 30, 60_000)) return apiError("Too many security requests. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;
  try {
    const { data, error } = await auth.supabase.auth.mfa.listFactors();
    if (error) return apiError("Could not read security factors.", 503, "MFA_UNAVAILABLE");
    return apiSuccess({ factors: (data.totp || []).map(({ id, friendly_name, status }) => ({ id, friendly_name, status })) });
  } catch {
    return apiError("Could not read security factors.", 503, "MFA_UNAVAILABLE");
  }
}

export async function POST(request: NextRequest) {
  if (!await rateLimit(request, "mfa-change", 10, 60_000)) return apiError("Too many security requests. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;
  const body = await readJson<{ action?: string; factorId?: string; challengeId?: string; code?: string }>(request, 8 * 1024);
  if (!body) return apiError("Invalid security request.");

  try {
    if (body.action === "enroll") {
      const { data, error } = await auth.supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "YouToClip authenticator" });
      if (error || !data.totp) return apiError("Could not enroll an authenticator. Confirm MFA is enabled for this Supabase project.", 503, "MFA_UNAVAILABLE");
      return apiSuccess({ factorId: data.id, qrCode: data.totp.qr_code });
    }

    if (body.action === "challenge") {
      if (!isFactorId(body.factorId)) return apiError("Invalid authenticator factor.");
      const { data, error } = await auth.supabase.auth.mfa.challenge({ factorId: body.factorId });
      if (error) return apiError("Could not start the verification challenge.", 400, "MFA_CHALLENGE_FAILED");
      return apiSuccess({ challengeId: data.id });
    }

    if (body.action === "verify") {
      if (!isFactorId(body.factorId) || !isFactorId(body.challengeId) || !/^\d{6}$/.test(body.code || "")) return apiError("Enter a valid six-digit authenticator code.");
      const { error } = await auth.supabase.auth.mfa.verify({ factorId: body.factorId, challengeId: body.challengeId, code: body.code! });
      if (error) return apiError("That authenticator code was not accepted.", 400, "MFA_CODE_INVALID");
      return apiSuccess({ message: "Multi-factor authentication is enabled." });
    }

    if (body.action === "unenroll") {
      if (!isFactorId(body.factorId)) return apiError("Invalid authenticator factor.");
      const { error } = await auth.supabase.auth.mfa.unenroll({ factorId: body.factorId });
      if (error) return apiError("Could not remove this factor.", 400, "MFA_REMOVE_FAILED");
      return apiSuccess({ message: "Authenticator factor removed." });
    }

    return apiError("Choose a valid security action.");
  } catch {
    return apiError("The security request could not be completed.", 503, "MFA_UNAVAILABLE");
  }
}
