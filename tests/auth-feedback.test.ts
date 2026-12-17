import { describe, expect, it } from "vitest";
import { authResponseErrorMessage } from "@/lib/auth-feedback";

describe("authentication API feedback", () => {
  it("shows the safe server message when an authentication request fails", () => {
    expect(authResponseErrorMessage({
      error: { code: "EMAIL_RECIPIENT_NOT_AUTHORIZED", message: "Supabase's sender is not authorized for this address." },
    })).toBe("Supabase's sender is not authorized for this address.");
  });

  it("uses a generic message for malformed or unsafe error payloads", () => {
    expect(authResponseErrorMessage(null)).toBe("The request could not be completed. Please try again.");
    expect(authResponseErrorMessage({ error: { code: "OTP", message: "  " } })).toBe("The request could not be completed. Please try again.");
    expect(authResponseErrorMessage({ error: "password=secret" })).toBe("The request could not be completed. Please try again.");
  });
});
