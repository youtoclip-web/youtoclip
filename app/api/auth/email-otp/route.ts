import { apiError } from "@/lib/http";

// Password login is required. Signup email confirmation remains in
// /api/auth/verify-email; this legacy endpoint no longer creates OTP sessions.
export async function POST() {
  return apiError("Email-code login is disabled. Sign in with your email address and password.", 410, "EMAIL_CODE_LOGIN_DISABLED");
}
