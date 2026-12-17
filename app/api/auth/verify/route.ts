import { apiError } from "@/lib/http";

// Phone verification by SMS is intentionally not supported. Email OTP is the
// only verification channel; submitted phone numbers are trial identifiers.
export async function POST() {
  return apiError("Phone OTP is not supported. Verify your account using the OTP sent to your email address.", 410, "PHONE_OTP_DISABLED");
}
