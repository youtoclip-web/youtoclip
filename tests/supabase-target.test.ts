import { describe, expect, it } from "vitest";
import {
  HOSTED_SUPABASE_PROJECT_REF,
  LOCAL_SUPABASE_PROJECT_ID,
  LOCAL_SUPABASE_URL,
  isBrowserSupabaseTargetAllowed,
  isServerSupabaseTargetAllowed,
} from "@/lib/supabase/target";

const hostedUrl = `https://${HOSTED_SUPABASE_PROJECT_REF}.supabase.co`;

describe("Supabase target validation", () => {
  it("accepts the hosted project only with its expected reference on the server", () => {
    expect(isServerSupabaseTargetAllowed(hostedUrl, {
      nodeEnv: "production",
      projectRef: HOSTED_SUPABASE_PROJECT_REF,
      serverOptIn: false,
      publicOptIn: false,
    })).toBe(true);
  });

  it("rejects the hosted URL with an incorrect project reference", () => {
    expect(isServerSupabaseTargetAllowed(hostedUrl, {
      nodeEnv: "development",
      projectRef: "another-project",
      serverOptIn: false,
      publicOptIn: false,
    })).toBe(false);
  });

  it("does not fall back to a hosted URL when development local mode is requested", () => {
    expect(isBrowserSupabaseTargetAllowed(hostedUrl, {
      nodeEnv: "development",
      publicOptIn: true,
    })).toBe(false);
    expect(isServerSupabaseTargetAllowed(hostedUrl, {
      nodeEnv: "development",
      projectRef: HOSTED_SUPABASE_PROJECT_REF,
      serverOptIn: true,
      publicOptIn: true,
    })).toBe(false);
  });

  it("rejects the local URL without opt-in", () => {
    expect(isServerSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "development",
      projectRef: LOCAL_SUPABASE_PROJECT_ID,
      serverOptIn: false,
      publicOptIn: false,
    })).toBe(false);
  });

  it("accepts the exact local URL only in development with both opt-ins and the local project ID", () => {
    expect(isServerSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "development",
      projectRef: LOCAL_SUPABASE_PROJECT_ID,
      serverOptIn: true,
      publicOptIn: true,
    })).toBe(true);
    expect(isServerSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "development",
      projectRef: LOCAL_SUPABASE_PROJECT_ID,
      serverOptIn: true,
      publicOptIn: false,
    })).toBe(false);
    expect(isServerSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "development",
      projectRef: LOCAL_SUPABASE_PROJECT_ID,
      serverOptIn: false,
      publicOptIn: true,
    })).toBe(false);
  });

  it("rejects local mode in production even when both opt-ins are true", () => {
    expect(isServerSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "production",
      projectRef: LOCAL_SUPABASE_PROJECT_ID,
      serverOptIn: true,
      publicOptIn: true,
    })).toBe(false);
  });

  it.each([
    "http://localhost:54321",
    "https://127.0.0.1:54321",
    "http://127.0.0.2:54321",
    "http://192.168.1.10:54321",
    "http://127.0.0.1:54322",
    "http://127.0.0.1:54321/",
    "http://example.com:54321",
  ])("rejects a non-exact local endpoint: %s", (url) => {
    expect(isServerSupabaseTargetAllowed(url, {
      nodeEnv: "development",
      projectRef: LOCAL_SUPABASE_PROJECT_ID,
      serverOptIn: true,
      publicOptIn: true,
    })).toBe(false);
  });

  it("requires the public opt-in and development mode for a browser local target", () => {
    expect(isBrowserSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "development",
      publicOptIn: false,
    })).toBe(false);
    expect(isBrowserSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "production",
      publicOptIn: true,
    })).toBe(false);
    expect(isBrowserSupabaseTargetAllowed(LOCAL_SUPABASE_URL, {
      nodeEnv: "development",
      publicOptIn: true,
    })).toBe(true);
  });
});
