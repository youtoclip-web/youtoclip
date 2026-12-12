import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  rateLimit: vi.fn(async () => true),
  signUp: vi.fn(async () => ({ error: null })),
  resend: vi.fn(async () => ({ error: null })),
  signInWithOtp: vi.fn(async () => ({ error: null })),
  verifyOtp: vi.fn(async () => ({ error: null })),
}));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createSupabaseServerClient }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/public-env", () => ({ publicEnv: { appUrl: "http://localhost:3000" } }));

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
      signUp: mocks.signUp,
      resend: mocks.resend,
      signInWithOtp: mocks.signInWithOtp,
      verifyOtp: mocks.verifyOtp,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createSupabaseServerClient.mockResolvedValue(supabase);
  });

  it("starts signup using the existing password account and requests confirmation by email OTP", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(makeRequest("/api/auth/signup", {
      email: "user@example.com",
      password: "a-long-password",
      phone: "+919876543210",
    }));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.message).toContain("6-digit confirmation code");
    expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "user@example.com" }));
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
  });

  it("resends signup confirmation codes with rate limiting", async () => {
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const response = await POST(makeRequest("/api/auth/verify-email", { action: "resend", email: "user@example.com" }));

    expect(response.status).toBe(200);
    expect(mocks.rateLimit).toHaveBeenCalledWith(expect.any(NextRequest), "signup-otp-resend", 3, 60_000);
    expect(mocks.resend).toHaveBeenCalledWith(expect.objectContaining({ type: "signup", email: "user@example.com" }));
  });

  it("sends passwordless login OTP without allowing implicit account creation", async () => {
    const { POST } = await import("@/app/api/auth/email-otp/route");
    const response = await POST(makeRequest("/api/auth/email-otp", { action: "send", email: "user@example.com" }));

    expect(response.status).toBe(200);
    expect(mocks.signInWithOtp).toHaveBeenCalledWith({ email: "user@example.com", options: { shouldCreateUser: false } });
  });

  it("verifies login OTP with email type and a bounded attempt rate", async () => {
    const { POST } = await import("@/app/api/auth/email-otp/route");
    const response = await POST(makeRequest("/api/auth/email-otp", {
      action: "verify",
      email: "user@example.com",
      token: "654321",
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.redirect).toBe("/dashboard");
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ email: "user@example.com", token: "654321", type: "email" });
    expect(mocks.rateLimit).toHaveBeenCalledWith(expect.any(NextRequest), "login-otp-verify", 10, 60_000);
  });

  it("rejects malformed codes before contacting Supabase", async () => {
    const { POST } = await import("@/app/api/auth/email-otp/route");
    const response = await POST(makeRequest("/api/auth/email-otp", {
      action: "verify",
      email: "user@example.com",
      token: "12ab",
    }));

    expect(response.status).toBe(400);
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });
});
