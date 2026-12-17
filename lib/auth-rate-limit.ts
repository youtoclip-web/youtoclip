import { apiError } from "@/lib/http";
import type { RateLimitDecision } from "@/lib/rate-limit";

export function authRateLimitError(decision: RateLimitDecision, scope: string) {
  if (decision.allowed) return null;
  if (decision.reason === "unavailable") {
    console.error(JSON.stringify({
      event: "auth_rate_limit_unavailable",
      limiter: "check_rate_limit",
      scope,
      provider_code: decision.errorCode || "unknown",
      provider_status: decision.status ?? null,
    }));
    return apiError("Signup protection is temporarily unavailable. Please try again later.", 503, "RATE_LIMIT_UNAVAILABLE");
  }
  console.warn(JSON.stringify({ event: "auth_rate_limited", scope }));
  return apiError("Too many attempts. Try again shortly.", 429, "RATE_LIMITED");
}
