import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  rateLimitDecision: vi.fn(async (): Promise<
    | { allowed: true }
    | { allowed: false; reason: "limited" }
    | { allowed: false; reason: "unavailable"; errorCode?: string; status?: number }
  > => ({ allowed: true })),
  rateLimit: vi.fn(async () => true),
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
  resend: vi.fn(async (params?: { type: string; email: string }): Promise<{ error: unknown }> => {
    void params;
    return { error: null };
  }),
  verifyOtp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
  createUser: vi.fn(async (): Promise<{ data: { user: { id: string } | null }; error: unknown }> => ({ data: { user: { id: "user-a" } }, error: null })),
  rpc: vi.fn(),
  phoneHashSecret: "unit-test-phone-hash-key",
}));

vi.mock("@/lib/rate-limit", () => ({ rateLimitDecision: mocks.rateLimitDecision, rateLimit: mocks.rateLimit }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createSupabaseServerClient }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: mocks.createSupabaseAdminClient }));
vi.mock("@/lib/env", () => ({ serverEnv: { phoneHashSecret: mocks.phoneHashSecret } }));

function post(path: string, body: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("email-only account registration and confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimitDecision.mockResolvedValue({ allowed: true });
    mocks.resend.mockResolvedValue({ error: null });
    mocks.verifyOtp.mockResolvedValue({
      data: {
        user: {
          id: "user-a",
          email: "person@example.com",
          email_confirmed_at: "2026-12-15T00:00:00.000Z",
          app_metadata: { trial_phone_e164: "+919876543210" },
        },
      },
      error: null,
    });
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: { id: "user-a", email_confirmed_at: "2026-12-15T00:00:00.000Z" } },
      error: null,
    });
    mocks.createUser.mockResolvedValue({ data: { user: { id: "user-a" } }, error: null });
    mocks.rpc.mockResolvedValue({ error: null });
    const supabase = {
      auth: {
        resend: mocks.resend,
        verifyOtp: mocks.verifyOtp,
        signInWithPassword: mocks.signInWithPassword,
        signOut: mocks.signOut,
      },
    };
    mocks.createSupabaseServerClient.mockResolvedValue(supabase);
    mocks.createSupabaseAdminClient.mockReturnValue({
      auth: { admin: { createUser: mocks.createUser } },
      rpc: mocks.rpc,
    });
  });

  it("creates an unconfirmed account with an immutable E.164 trial phone and requests OTP for the submitted email", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post("/api/auth/signup", {
      email: "person@example.com",
      password: "a-long-test-password",
      phone: "98765 43210",
    }));

    expect(response.status).toBe(201);
    expect(mocks.createUser).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-long-test-password",
      email_confirm: false,
      app_metadata: { trial_phone_e164: "+919876543210" },
    });
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "person@example.com",
      options: { emailRedirectTo: expect.stringMatching(/\/auth\/callback$/) },
    });
    expect(mocks.resend).toHaveBeenCalledTimes(1);
  });

  it("does not claim an OTP was sent when Supabase rejects the email request", async () => {
    mocks.resend.mockResolvedValueOnce({ error: new Error("delivery rejected") });
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post("/api/auth/signup", {
      email: "person@example.com",
      password: "a-long-test-password",
      phone: "9876543210",
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("EMAIL_OTP_REQUEST_FAILED");
    expect(body.error.message).not.toMatch(/sent.*OTP/i);
  });

  it("returns a safe account-creation error and does not request OTP after a non-duplicate Admin failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.createUser.mockResolvedValueOnce({ data: { user: null }, error: { code: "bad_jwt", status: 401, message: "secret must not leak" } });
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post("/api/auth/signup", {
      email: "person@example.com",
      password: "a-long-test-password",
      phone: "9876543210",
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("SUPABASE_SERVER_AUTH_FAILED");
    expect(JSON.stringify(body)).not.toContain("secret must not leak");
    expect(mocks.resend).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"provider_code":"bad_jwt"'));
    expect(log.mock.calls[0][0]).not.toContain("secret must not leak");
    log.mockRestore();
  });

  it("retries confirmation for an existing unconfirmed email without creating another user", async () => {
    mocks.createUser.mockResolvedValueOnce({ data: { user: null }, error: { code: "email_exists", status: 422, message: "User already registered" } });
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post("/api/auth/signup", {
      email: "person@example.com",
      password: "a-long-test-password",
      phone: "9876543210",
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.emailOtpRequested).toBe(true);
    expect(body.message).toContain("Supabase accepted");
    expect(mocks.createUser).toHaveBeenCalledTimes(1);
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "person@example.com",
      options: { emailRedirectTo: expect.stringMatching(/\/auth\/callback$/) },
    });
  });

  it("returns a specific safe provider error when the recipient is not authorized", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.resend.mockResolvedValueOnce({ error: { code: "email_address_not_authorized", status: 403, message: "email person@example.com not authorized" } });
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post("/api/auth/signup", {
      email: "person@example.com",
      password: "a-long-test-password",
      phone: "9876543210",
    }));
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error.code).toBe("EMAIL_RECIPIENT_NOT_AUTHORIZED");
    expect(body.error.message).toContain("not authorized");
    expect(JSON.stringify(body)).not.toContain("person@example.com");
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"provider_code":"email_address_not_authorized"'));
    expect(log.mock.calls[0][0]).not.toContain("person@example.com");
    log.mockRestore();
  });

  it("reports rate-limit infrastructure failure before calling Supabase Auth", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.rateLimitDecision.mockResolvedValueOnce({ allowed: false, reason: "unavailable", errorCode: "42501", status: 403 });
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(post("/api/auth/signup", {
      email: "person@example.com",
      password: "a-long-test-password",
      phone: "9876543210",
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("RATE_LIMIT_UNAVAILABLE");
    expect(body.error.code).not.toBe("EMAIL_OTP_REQUEST_FAILED");
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.createUser).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"provider_code":"42501"'));
    log.mockRestore();
  });

  it("verifies the signup email OTP then claims trial eligibility by phone digest", async () => {
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const response = await POST(post("/api/auth/verify-email", {
      action: "verify",
      email: "person@example.com",
      token: "123456",
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ email: "person@example.com", token: "123456", type: "signup" });
    expect(mocks.rpc).toHaveBeenCalledWith("confirm_phone_and_claim_trial", expect.objectContaining({ p_user_id: "user-a" }));
    expect(body.redirect).toBe("/dashboard");
  });

  it("returns the resend provider error and does not report false success", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.resend.mockResolvedValueOnce({ error: { code: "over_email_send_rate_limit", status: 429, message: "too many emails" } });
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const response = await POST(post("/api/auth/verify-email", { action: "resend", email: "person@example.com" }));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.error.code).toBe("EMAIL_SEND_RATE_LIMITED");
    expect(body.emailOtpRequested).toBeUndefined();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"provider_code":"over_email_send_rate_limit"'));
    expect(log.mock.calls[0][0]).not.toContain("too many emails");
    log.mockRestore();
  });

  it("reports rate-limit infrastructure failure for resend without calling Auth", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.rateLimitDecision.mockResolvedValueOnce({ allowed: false, reason: "unavailable", errorCode: "42501", status: 403 });
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const response = await POST(post("/api/auth/verify-email", { action: "resend", email: "person@example.com" }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("RATE_LIMIT_UNAVAILABLE");
    expect(mocks.resend).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"provider_code":"42501"'));
    log.mockRestore();
  });

  it("requests an email OTP only when resending signup confirmation", async () => {
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const response = await POST(post("/api/auth/verify-email", { action: "resend", email: "person@example.com" }));

    expect(response.status).toBe(200);
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "person@example.com",
      options: { emailRedirectTo: expect.stringMatching(/\/auth\/callback$/) },
    });
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it("logs in only with email and password", async () => {
    const { POST } = await import("@/app/api/auth/login/route");
    const response = await POST(post("/api/auth/login", { email: "person@example.com", password: "test-password" }));

    expect(response.status).toBe(200);
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "person@example.com", password: "test-password" });
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(mocks.resend).not.toHaveBeenCalled();
  });

  it("does not create a session for an unconfirmed password login", async () => {
    mocks.signInWithPassword.mockResolvedValueOnce({ data: { user: { id: "user-a" } }, error: null });
    const { POST } = await import("@/app/api/auth/login/route");
    const response = await POST(post("/api/auth/login", { email: "person@example.com", password: "test-password" }));

    expect(response.status).toBe(401);
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it("does not clear an existing session when password authentication fails", async () => {
    mocks.signInWithPassword.mockResolvedValueOnce({ data: { user: null }, error: new Error("invalid credentials") });
    const { POST } = await import("@/app/api/auth/login/route");
    const response = await POST(post("/api/auth/login", { email: "person@example.com", password: "wrong-password" }));

    expect(response.status).toBe(401);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("disables legacy SMS verification and email-code login endpoints", async () => {
    const sms = await import("@/app/api/auth/verify/route");
    const emailCode = await import("@/app/api/auth/email-otp/route");
    const smsResponse = await sms.POST();
    const emailCodeResponse = await emailCode.POST();

    expect(smsResponse.status).toBe(410);
    expect(emailCodeResponse.status).toBe(410);
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(mocks.resend).not.toHaveBeenCalled();
  });
});
