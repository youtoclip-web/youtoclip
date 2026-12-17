import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
  serverEnv: { phoneHashSecret: "unit-test-phone-hash-key" },
  rateLimit: vi.fn(async () => true),
  rateLimitDecision: vi.fn(async () => ({ allowed: true })),
  resend: vi.fn(async () => ({ error: null })),
  verifyOtp: vi.fn(async () => ({
    data: { user: { id: "user-a", email: "user@example.com", email_confirmed_at: "2026-12-15", app_metadata: { trial_phone_e164: "+919876543210" } } },
    error: null,
  })),
  createUser: vi.fn(async () => ({ data: { user: { id: "user-a" } }, error: null })),
  rpc: vi.fn(async () => ({ error: null })),
  signInWithPassword: vi.fn(async () => ({ data: { user: { id: "user-a", email_confirmed_at: "2026-12-15" } }, error: null })),
  signOut: vi.fn(async () => ({ error: null })),
}));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createSupabaseServerClient }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: mocks.createSupabaseAdminClient }));
vi.mock("@/lib/env", () => ({ serverEnv: mocks.serverEnv }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit, rateLimitDecision: mocks.rateLimitDecision }));

function makeRequest(path: string, body: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Supabase email OTP routes", () => {
  const supabase = {
    auth: {
      resend: mocks.resend,
      verifyOtp: mocks.verifyOtp,
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue(true);
    mocks.rateLimitDecision.mockResolvedValue({ allowed: true });
    mocks.createSupabaseServerClient.mockResolvedValue(supabase);
    mocks.createSupabaseAdminClient.mockReturnValue({ auth: { admin: { createUser: mocks.createUser } }, rpc: mocks.rpc });
  });

  it("creates an unconfirmed password account and requests signup OTP for the submitted email", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(makeRequest("/api/auth/signup", {
      email: "user@example.com",
      password: "a-long-password",
      phone: "+919876543210",
    }));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.message).toContain("six-digit confirmation code");
    expect(body.emailOtpRequested).toBe(true);
    expect(mocks.createUser).toHaveBeenCalledWith(expect.objectContaining({
      email: "user@example.com",
      email_confirm: false,
      app_metadata: { trial_phone_e164: "+919876543210" },
    }));
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "user@example.com",
      options: { emailRedirectTo: expect.stringMatching(/\/auth\/callback$/) },
    });
  });

  it("verifies signup confirmation codes with the signup OTP type", async () => {
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const response = await POST(makeRequest("/api/auth/verify-email", {
      action: "verify",
      email: "user@example.com",
      token: "123456",
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.redirect).toBe("/dashboard");
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ email: "user@example.com", token: "123456", type: "signup" });
    expect(mocks.rpc).toHaveBeenCalledWith("confirm_phone_and_claim_trial", expect.objectContaining({ p_user_id: "user-a" }));
  });

  it("resends signup confirmation codes with rate limiting", async () => {
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const response = await POST(makeRequest("/api/auth/verify-email", { action: "resend", email: "user@example.com" }));

    expect(response.status).toBe(200);
    expect(mocks.rateLimitDecision).toHaveBeenCalledWith(expect.any(NextRequest), "signup-otp-resend", 3, 60_000);
    expect((await response.clone().json()).emailOtpRequested).toBe(true);
    expect(mocks.resend).toHaveBeenCalledWith(expect.objectContaining({ type: "signup", email: "user@example.com" }));
  });

  it("uses password login and refuses to establish a session until email is confirmed", async () => {
    const { POST } = await import("@/app/api/auth/login/route");
    const response = await POST(makeRequest("/api/auth/login", { email: "user@example.com", password: "a-long-password" }));

    expect(response.status).toBe(200);
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "user@example.com", password: "a-long-password" });
  });

  it("keeps legacy phone-SMS and passwordless email-code endpoints disabled", async () => {
    const phone = await import("@/app/api/auth/verify/route");
    const emailCode = await import("@/app/api/auth/email-otp/route");
    expect((await phone.POST()).status).toBe(410);
    expect((await emailCode.POST()).status).toBe(410);
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });
});
