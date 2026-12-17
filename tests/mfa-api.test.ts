import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  rateLimit: vi.fn(async () => true),
  listFactors: vi.fn(),
  verify: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({ authenticateRequest: mocks.authenticateRequest }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));

function request(body?: unknown) {
  return new NextRequest("http://localhost/api/auth/mfa", {
    method: body ? "POST" : "GET",
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
}

describe("server-side MFA API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue(true);
    mocks.authenticateRequest.mockResolvedValue({
      user: { id: "owner-a" },
      response: null,
      supabase: { auth: { mfa: { listFactors: mocks.listFactors, verify: mocks.verify } } },
    });
  });

  it("requires a validated session before listing authenticator factors", async () => {
    const { apiError } = await import("@/lib/http");
    mocks.authenticateRequest.mockResolvedValue({ user: null, response: apiError("Sign in to continue.", 401, "AUTH_REQUIRED") });
    const { GET } = await import("@/app/api/auth/mfa/route");
    const response = await GET(request());
    expect(response.status).toBe(401);
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });

  it("returns only the signed-in user’s factor fields", async () => {
    mocks.listFactors.mockResolvedValue({
      data: { totp: [{ id: "factor-a", friendly_name: "Personal phone", status: "verified", secret: "must-not-leak" }] },
      error: null,
    });
    const { GET } = await import("@/app/api/auth/mfa/route");
    const response = await GET(request());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ factors: [{ id: "factor-a", friendly_name: "Personal phone", status: "verified" }] });
    expect(mocks.listFactors).toHaveBeenCalledOnce();
  });

  it("rejects malformed factor IDs before asking Supabase to verify them", async () => {
    const { POST } = await import("@/app/api/auth/mfa/route");
    const response = await POST(request({ action: "verify", factorId: "another-users-factor", challengeId: "challenge-a", code: "123456" }));
    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
  });
});
