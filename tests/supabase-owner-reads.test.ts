import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  createAdmin: vi.fn(),
  hasSupabaseServerConfig: vi.fn(() => true),
  hasR2Config: vi.fn(() => true),
  rateLimit: vi.fn(async () => true),
  signUploadPart: vi.fn(async () => "https://r2.example/signed-part"),
  signedPrivateDownload: vi.fn(async () => "https://r2.example/signed-clip"),
  completeMultipartUpload: vi.fn(async () => undefined),
  headMediaObject: vi.fn(async () => ({ ContentLength: 100 })),
  abortMultipartUpload: vi.fn(async () => undefined),
  deleteMediaObject: vi.fn(async () => undefined),
  getR2Client: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({ authenticateRequest: mocks.authenticateRequest }));
vi.mock("@/lib/env", () => ({ hasSupabaseServerConfig: mocks.hasSupabaseServerConfig, hasR2Config: mocks.hasR2Config }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/storage/r2", () => ({
  signUploadPart: mocks.signUploadPart,
  signedPrivateDownload: mocks.signedPrivateDownload,
  completeMultipartUpload: mocks.completeMultipartUpload,
  headMediaObject: mocks.headMediaObject,
  abortMultipartUpload: mocks.abortMultipartUpload,
  deleteMediaObject: mocks.deleteMediaObject,
  getR2Client: mocks.getR2Client,
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: mocks.createAdmin }));

type QueryResult = { data?: unknown; error?: unknown };

function makeQuery(result: QueryResult) {
  const filters: Array<[string, ...unknown[]]> = [];
  const query: Record<string, unknown> & { filters: Array<[string, ...unknown[]]> } = { filters };
  for (const method of ["select", "order", "limit", "in", "is", "update", "insert", "upsert"]) {
    query[method] = vi.fn((...args: unknown[]) => {
      if (method !== "select" && method !== "order" && method !== "limit") filters.push([method, ...args]);
      return query;
    });
  }
  query.eq = vi.fn((...args: unknown[]) => { filters.push(["eq", ...args]); return query; });
  query.maybeSingle = vi.fn(async () => result);
  query.single = vi.fn(async () => result);
  query.then = (resolve: (value: QueryResult) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return query;
}

function makeDb(results: Record<string, QueryResult> = {}) {
  const queries: Array<{ table: string; query: ReturnType<typeof makeQuery> }> = [];
  const db = {
    queries,
    from: vi.fn((table: string) => {
      const query = makeQuery(results[table] || { data: [], error: null });
      queries.push({ table, query });
      return query;
    }),
    rpc: vi.fn(async () => ({ data: null, error: null })),
    auth: { admin: { deleteUser: vi.fn(async () => ({ error: null })) } },
  };
  return db;
}

function request(url: string, method = "GET", body?: unknown) {
  return new NextRequest(url, {
    method,
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
}

const ownerId = "owner-a";
const clip = {
  id: "clip-a",
  user_id: ownerId,
  object_key: "users/owner-a/clips/job-a/01.mp4",
  title: "Clip",
  download_expires_at: new Date(Date.now() + 60_000).toISOString(),
  deleted_at: null,
};

describe("authenticated owner reads in Supabase API routes", () => {
  let userDb: ReturnType<typeof makeDb>;
  let adminDb: ReturnType<typeof makeDb>;

  beforeEach(() => {
    vi.clearAllMocks();
    userDb = makeDb();
    adminDb = makeDb();
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    mocks.createAdmin.mockReturnValue(adminDb);
    mocks.getR2Client.mockReturnValue({ send: vi.fn(async () => undefined) });
  });

  it("loads jobs and entitlements through the owner session while keeping ad_config server-only", async () => {
    userDb = makeDb({
      processing_jobs: { data: [{ id: "job-a", status: "rendering", entitlement_id: "ent-a", uploads: { original_name: "input.mp4" }, generated_clips: [] }], error: null },
      entitlements: { data: [{ id: "ent-a", plan_code: "free_trial" }], error: null },
    });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    adminDb = makeDb({ ad_config: { data: { enabled: true, provider: "none", publisher_id: null, slot_ids: {} }, error: null } });
    mocks.createAdmin.mockReturnValue(adminDb);

    const { GET } = await import("@/app/api/jobs/route");
    const response = await GET(request("http://localhost/api/jobs"));

    expect(response.status).toBe(200);
    expect(userDb.queries.map(({ table }) => table)).toEqual(["processing_jobs", "entitlements"]);
    expect(userDb.queries[0].query.filters).toContainEqual(["eq", "user_id", ownerId]);
    expect(adminDb.queries.map(({ table }) => table)).toEqual(["ad_config"]);
  });

  it.each([
    ["preview", () => import("@/app/api/clips/[clipId]/preview/route")],
    ["download", () => import("@/app/api/clips/[clipId]/download/route")],
  ])("uses owner RLS for clip %s and keeps signed URL generation server-side", async (_label, loadRoute) => {
    userDb = makeDb({ generated_clips: { data: clip, error: null } });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    const { GET } = await loadRoute();
    const response = await GET(request("http://localhost/api/clips/clip-a"), { params: Promise.resolve({ clipId: "clip-a" }) });

    expect(response.status).toBe(200);
    expect(userDb.queries.map(({ table }) => table)).toEqual(["generated_clips"]);
    expect(userDb.queries[0].query.filters).toContainEqual(["eq", "user_id", ownerId]);
    expect(mocks.signedPrivateDownload).toHaveBeenCalledOnce();
    expect(mocks.createAdmin).not.toHaveBeenCalled();
  });

  it("does not sign an RLS-filtered clip that is unavailable to the owner", async () => {
    userDb = makeDb({ generated_clips: { data: null, error: null } });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    const { GET } = await import("@/app/api/clips/[clipId]/download/route");
    const response = await GET(request("http://localhost/api/clips/other-user-clip"), { params: Promise.resolve({ clipId: "other-user-clip" }) });

    expect(response.status).toBe(404);
    expect(mocks.signedPrivateDownload).not.toHaveBeenCalled();
    expect(mocks.createAdmin).not.toHaveBeenCalled();
  });

  it("does not issue a download link for an expired clip filtered by RLS", async () => {
    userDb = makeDb({ generated_clips: { data: null, error: null } });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    const { GET } = await import("@/app/api/clips/[clipId]/preview/route");
    const response = await GET(request("http://localhost/api/clips/expired-clip"), { params: Promise.resolve({ clipId: "expired-clip" }) });

    expect(response.status).toBe(404);
    expect(mocks.signedPrivateDownload).not.toHaveBeenCalled();
    expect(mocks.createAdmin).not.toHaveBeenCalled();
  });

  it("reads multipart part metadata from the authenticated owner session", async () => {
    userDb = makeDb({ processing_jobs: { data: { id: "job-a", user_id: ownerId, status: "uploading", upload_id: "upload-a", uploads: { size_bytes: 100, original_object_key: "original/a.mp4", multipart_upload_id: "multipart-a" } }, error: null } });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    const { POST } = await import("@/app/api/uploads/[jobId]/parts/route");
    const response = await POST(request("http://localhost/api/uploads/job-a/parts", "POST", { partNumbers: [1] }), { params: Promise.resolve({ jobId: "job-a" }) });

    expect(response.status).toBe(200);
    expect(userDb.queries[0].table).toBe("processing_jobs");
    expect(userDb.queries[0].query.filters).toContainEqual(["eq", "user_id", ownerId]);
    expect(mocks.signUploadPart).toHaveBeenCalledOnce();
    expect(mocks.createAdmin).not.toHaveBeenCalled();
  });

  it("reads upload completion metadata as owner and reports blocked privileged writes", async () => {
    userDb = makeDb({ processing_jobs: { data: { id: "job-a", user_id: ownerId, status: "uploading", upload_id: "upload-a", uploads: { size_bytes: 100, original_object_key: "original/a.mp4", multipart_upload_id: "multipart-a" } }, error: null } });
    adminDb = makeDb({ uploads: { data: null, error: { code: "42501" } } });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    mocks.createAdmin.mockReturnValue(adminDb);
    const { POST } = await import("@/app/api/uploads/[jobId]/complete/route");
    const response = await POST(request("http://localhost/api/uploads/job-a/complete", "POST", { parts: [{ partNumber: 1, etag: "etag" }] }), { params: Promise.resolve({ jobId: "job-a" }) });

    expect(userDb.queries[0].table).toBe("processing_jobs");
    expect(userDb.queries[0].query.filters).toContainEqual(["eq", "user_id", ownerId]);
    expect(adminDb.queries.map(({ table }) => table)).toEqual(["uploads"]);
    expect(adminDb.rpc).toHaveBeenCalledWith("worker_fail_job", expect.any(Object));
    expect(response.status).toBe(503);
  });

  it("does not claim usage was restored when the completion compensation RPC fails", async () => {
    userDb = makeDb({ processing_jobs: { data: { id: "job-a", user_id: ownerId, status: "uploading", upload_id: "upload-a", uploads: { size_bytes: 100, original_object_key: "original/a.mp4", multipart_upload_id: "multipart-a" } }, error: null } });
    adminDb = makeDb({ uploads: { data: null, error: { code: "42501" } } });
    adminDb.rpc.mockResolvedValue({ data: null, error: { code: "42501" } } as never);
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    mocks.createAdmin.mockReturnValue(adminDb);
    const { POST } = await import("@/app/api/uploads/[jobId]/complete/route");
    const response = await POST(request("http://localhost/api/uploads/job-a/complete", "POST", { parts: [{ partNumber: 1, etag: "etag" }] }), { params: Promise.resolve({ jobId: "job-a" }) });
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("UPLOAD_FINALIZE_RECONCILIATION_REQUIRED");
    expect(body.error.message).toContain("could not confirm");
  });

  it("reads abort metadata through owner RLS and retains the server failure RPC", async () => {
    userDb = makeDb({ processing_jobs: { data: { id: "job-a", user_id: ownerId, status: "uploading", uploads: { original_object_key: "original/a.mp4", multipart_upload_id: "multipart-a" } }, error: null } });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    const { POST } = await import("@/app/api/uploads/[jobId]/abort/route");
    const response = await POST(request("http://localhost/api/uploads/job-a/abort", "POST"), { params: Promise.resolve({ jobId: "job-a" }) });

    expect(response.status).toBe(200);
    expect(userDb.queries[0].query.filters).toContainEqual(["eq", "user_id", ownerId]);
    expect(adminDb.queries).toHaveLength(0);
    expect(adminDb.rpc).toHaveBeenCalledWith("worker_fail_job", expect.any(Object));
    expect(mocks.abortMultipartUpload).toHaveBeenCalledOnce();
    expect(mocks.deleteMediaObject).toHaveBeenCalledOnce();
  });

  it("reads account media metadata with user RLS but keeps account deletion privileged", async () => {
    userDb = makeDb({ uploads: { data: [], error: null }, storage_objects: { data: [], error: null } });
    mocks.authenticateRequest.mockResolvedValue({ user: { id: ownerId }, response: null, supabase: userDb });
    const { POST } = await import("@/app/api/account/delete/route");
    const response = await POST(request("http://localhost/api/account/delete", "POST", { confirm: "DELETE" }));

    expect(response.status).toBe(200);
    expect(userDb.queries.map(({ table }) => table)).toEqual(["uploads", "storage_objects"]);
    expect(userDb.queries.every(({ query }) => (query.filters as Array<[string, ...unknown[]]>).some(([operation, column, value]) => operation === "eq" && column === "user_id" && value === ownerId))).toBe(true);
    expect(adminDb.auth.admin.deleteUser).toHaveBeenCalledWith(ownerId);
  });
});
