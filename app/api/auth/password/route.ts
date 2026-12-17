import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!await rateLimit(request, "password-update", 5, 60_000)) return apiError("Too many password update attempts. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;
  const body = await readJson<{ password?: string }>(request, 8 * 1024);
  if (!body?.password || body.password.length < 10 || body.password.length > 128) return apiError("Use a password between 10 and 128 characters.");
  try {
    const { error } = await auth.supabase.auth.updateUser({ password: body.password });
    if (error) return apiError("The recovery session is invalid or the password could not be changed.", 400, "PASSWORD_UPDATE_FAILED");
    return apiSuccess({ message: "Password updated.", redirect: "/dashboard" });
  } catch {
    return apiError("The recovery session is invalid or the password could not be changed.", 400, "PASSWORD_UPDATE_FAILED");
  }
}
