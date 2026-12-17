import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  rateLimit: vi.fn(async () => true),
  hasSupabaseServerConfig: vi.fn(() => true),
  hasR2Config: vi.fn(() => true),
  getServiceReadiness: vi.fn(async () => ({ uploadReady: true, aiReady: true })),
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
  createMultipartUpload: vi.fn(async () => "multipart-a"),
  abortMultipartUpload: vi.fn(async () => undefined),
  newObjectKey: vi.fn((userId: string) => `users/${userId}/originals/test-video`),
  serverEnv: { maxUploadBytes: 1024, originalRetentionDays: undefined as number | undefined },
  adminFilters: [] as Array<[string, unknown]>,
}));

vi.mock("@/lib/api-auth", () => ({ authenticateRequest: mocks.authenticateRequest }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/env", () => ({ hasSupabaseServerConfig: mocks.hasSupabaseServerConfig, hasR2Config: mocks.hasR2Config, serverEnv: mocks.serverEnv }));
vi.mock("@/lib/service-readiness", () => ({ getServiceReadiness: mocks.getServiceReadiness }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createSupabaseServerClient }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: mocks.createSupabaseAdminClient }));
vi.mock("@/lib/storage/r2", () => ({
  abortMultipartUpload: mocks.abortMultipartUpload,
  createMultipartUpload: mocks.createMultipartUpload,
  newObjectKey: mocks.newObjectKey,
}));

function request(body: unknown) {
  return new NextRequest("http://localhost/api/uploads/init", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "my-video.mp4",
    type: "video/mp4",
    size: 900,
    duration: 24,
    format: "captions",
    clipCount: 2,
    idempotencyKey: "upload-attempt-a",
    ...overrides,
  };
}

function makeUserClient(
  rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: string | null; error: unknown }>,
  lookup: { data: { id: string } | null; error: unknown } = { data: { id: "upload-a" }, error: null },
) {
  const filters: Array<[string, unknown]> = [];
  type Query = {
    select: (columns: string) => Query;
    eq: (column: string, value: unknown) => Query;
    maybeSingle: () => Promise<typeof lookup>;
  };
  const query: Query = {
    select: vi.fn(() => query),
    eq: vi.fn((column: string, value: unknown) => {
      filters.push([column, value]);
      return query;
    }),
    maybeSingle: vi.fn(async () => lookup),
  };
  return { rpc, from: vi.fn(() => query), filters };
}

describe("upload initialization validation and ownership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServiceReadiness.mockResolvedValue({ uploadReady: true, aiReady: true });
    mocks.adminFilters.length = 0;
    mocks.authenticateRequest.mockResolvedValue({
      user: { id: "owner-a", phone_confirmed_at: "2026-12-01T00:00:00.000Z" },
      response: null,
    });
    mocks.createSupabaseServerClient.mockResolvedValue(makeUserClient(async () => ({ data: "job-a", error: null })));

    const updateQuery: { eq: (column: string, value: unknown) => typeof updateQuery; then: (resolve: (value: { error: null }) => unknown, reject: (reason: unknown) => unknown) => Promise<unknown> } = {
      eq(column, value) {
        mocks.adminFilters.push([column, value]);
        return updateQuery;
      },
      then(resolve, reject) {
        return Promise.resolve({ error: null }).then(resolve, reject);
      },
    };
    mocks.createSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => ({ update: vi.fn(() => updateQuery) })) });
  });

  it.each([
    ["unsupported media type", { type: "application/pdf" }],
    ["oversized media", { size: 1025 }],
    ["invalid clip count", { clipCount: 16 }],
  ])("rejects %s before reserving a job", async (_label, overrides) => {
    const { POST } = await import("@/app/api/uploads/init/route");
    const response = await POST(request(validBody(overrides)));

    expect(response.status).toBe(400);
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.createMultipartUpload).not.toHaveBeenCalled();
  });

  it("reserves the upload through the authenticated user's client and scopes storage metadata to that user", async () => {
    const userRpc = vi.fn(async () => ({ data: "job-a", error: null }));
    const userClient = makeUserClient(userRpc);
    mocks.createSupabaseServerClient.mockResolvedValue(userClient);
    const { POST } = await import("@/app/api/uploads/init/route");
    const response = await POST(request(validBody()));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.jobId).toBe("job-a");
    expect(userRpc).toHaveBeenCalledWith("reserve_video_job", expect.objectContaining({
      p_object_key: "users/owner-a/originals/test-video",
      p_name: "my-video.mp4",
      p_idempotency_key: "upload-attempt-a",
    }));
    expect(mocks.newObjectKey).toHaveBeenCalledWith("owner-a", "originals");
    expect(mocks.adminFilters).toContainEqual(["user_id", "owner-a"]);
    expect(userClient.filters).toContainEqual(["user_id", "owner-a"]);
    const reservedUploadId = userClient.filters.find(([column]) => column === "id")?.[1];
    expect(String(reservedUploadId)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it("does not start an orphaned R2 multipart upload when an idempotency key replays an existing job", async () => {
    const userRpc = vi.fn(async () => ({ data: "existing-job-a", error: null }));
    const userClient = makeUserClient(userRpc, { data: null, error: null });
    mocks.createSupabaseServerClient.mockResolvedValue(userClient);
    const { POST } = await import("@/app/api/uploads/init/route");
    const response = await POST(request(validBody()));
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(userRpc).toHaveBeenCalledWith("reserve_video_job", expect.any(Object));
    expect(userClient.filters).toContainEqual(["user_id", "owner-a"]);
    expect(mocks.createMultipartUpload).not.toHaveBeenCalled();
  });

  it("fails closed when it cannot verify the upload reservation", async () => {
    const userRpc = vi.fn(async () => ({ data: "job-a", error: null }));
    mocks.createSupabaseServerClient.mockResolvedValue(makeUserClient(userRpc, { data: null, error: { message: "read failed" } }));
    const { POST } = await import("@/app/api/uploads/init/route");
    const response = await POST(request(validBody()));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("UPLOAD_RESERVATION_UNVERIFIED");
    expect(mocks.createMultipartUpload).not.toHaveBeenCalled();
  });

  it("does not require phone authentication before upload initialization", async () => {
    mocks.authenticateRequest.mockResolvedValue({ user: { id: "owner-a" }, response: null });
    const { POST } = await import("@/app/api/uploads/init/route");
    const response = await POST(request(validBody()));

    expect(response.status).toBe(200);
    expect(mocks.createMultipartUpload).toHaveBeenCalled();
  });

  it("does not reserve or upload a job until AI processing is ready", async () => {
    mocks.getServiceReadiness.mockResolvedValue({ uploadReady: true, aiReady: false });
    const { POST } = await import("@/app/api/uploads/init/route");
    const response = await POST(request(validBody()));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("PROCESSING_NOT_READY");
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.createMultipartUpload).not.toHaveBeenCalled();
  });

  it("returns the authoritative database rejection without exposing its raw error or starting R2", async () => {
    const userRpc = vi.fn(async () => ({ data: null, error: { message: "free trial clip count exceeds five" } }));
    mocks.createSupabaseServerClient.mockResolvedValue(makeUserClient(userRpc));
    const { POST } = await import("@/app/api/uploads/init/route");
    const response = await POST(request(validBody({ clipCount: 6 })));
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error.message).not.toContain("free trial clip count exceeds five");
    expect(mocks.createMultipartUpload).not.toHaveBeenCalled();
  });
});
