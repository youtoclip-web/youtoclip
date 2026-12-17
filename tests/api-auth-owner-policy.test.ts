import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  serverEnv: { adminUserIds: new Set<string>(), adminRequireMfa: false },
}));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createSupabaseServerClient }));
vi.mock("@/lib/env", () => ({ serverEnv: mocks.serverEnv }));
vi.mock("server-only", () => ({}));

describe("admin authorization lookup", () => {
  beforeEach(() => vi.clearAllMocks());

  it("checks the caller's admin_users row through the authenticated session", async () => {
    type Query = {
      select: (column: string) => Query;
      eq: (column: string, value: string) => Query;
      maybeSingle: () => Promise<{ data: { user_id: string } | null; error: null }>;
    };
    const query = {} as Query;
    query.select = vi.fn(() => query);
    query.eq = vi.fn(() => query);
    query.maybeSingle = vi.fn(async () => ({ data: { user_id: "admin-a" }, error: null }));
    const session = { from: vi.fn(() => query) };
    mocks.createSupabaseServerClient.mockResolvedValue(session);

    const { authorizeAdmin } = await import("@/lib/api-auth");
    const allowed = await authorizeAdmin({ id: "admin-a" } as never);

    expect(allowed).toBe(true);
    expect(session.from).toHaveBeenCalledWith("admin_users");
    expect(query.eq).toHaveBeenCalledWith("user_id", "admin-a");
  });
});
