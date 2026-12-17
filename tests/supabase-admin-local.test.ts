import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(() => ({ kind: "mock-admin-client" })),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

const hostedRef = "gyztghqkcrakjogptgpp";
const hostedUrl = `https://${hostedRef}.supabase.co`;

function setCommonEnv() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
  vi.stubEnv("NEXT_PUBLIC_ALLOW_LOCAL_SUPABASE", "false");
}

describe("Supabase admin client target isolation", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    setCommonEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("fails closed for local Auth and ignores a hosted service key", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_ALLOW_LOCAL_SUPABASE", "true");
    vi.stubEnv("SUPABASE_PROJECT_REF", "youtoclip-local");
    vi.stubEnv("ALLOW_LOCAL_SUPABASE", "true");
    vi.stubEnv("SUPABASE_SECRET_KEY", "hosted-key-must-not-be-used");

    const env = await import("@/lib/env");
    const admin = await import("@/lib/supabase/admin");

    expect(env.hasSupabasePublicConfig()).toBe(true);
    expect(env.serverEnv.supabaseSecretKey).toBeUndefined();
    expect(env.hasSupabaseServerConfig()).toBe(false);
    expect(admin.createSupabaseAdminClient()).toBeNull();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("does not fall back to hosted credentials when local mode is requested with a hosted URL", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", hostedUrl);
    vi.stubEnv("SUPABASE_PROJECT_REF", hostedRef);
    vi.stubEnv("ALLOW_LOCAL_SUPABASE", "true");
    vi.stubEnv("NEXT_PUBLIC_ALLOW_LOCAL_SUPABASE", "true");
    vi.stubEnv("SUPABASE_SECRET_KEY", "hosted-key-must-not-be-used");

    const env = await import("@/lib/env");
    const admin = await import("@/lib/supabase/admin");

    expect(env.hasSupabasePublicConfig()).toBe(false);
    expect(env.serverEnv.supabaseSecretKey).toBeUndefined();
    expect(env.hasSupabaseServerConfig()).toBe(false);
    expect(admin.createSupabaseAdminClient()).toBeNull();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("preserves hosted admin client behavior", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", hostedUrl);
    vi.stubEnv("SUPABASE_PROJECT_REF", hostedRef);
    vi.stubEnv("ALLOW_LOCAL_SUPABASE", "false");
    vi.stubEnv("SUPABASE_SECRET_KEY", "hosted-test-key");

    const env = await import("@/lib/env");
    const admin = await import("@/lib/supabase/admin");

    expect(env.hasSupabaseServerConfig()).toBe(true);
    expect(admin.createSupabaseAdminClient()).toEqual({ kind: "mock-admin-client" });
    expect(mocks.createClient).toHaveBeenCalledWith(hostedUrl, "hosted-test-key", expect.any(Object));
  });
});
