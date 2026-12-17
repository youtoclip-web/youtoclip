import { describe, expect, it } from "vitest";
import { getIntegrationStatus, withServerServiceChecks } from "@/lib/integration-status";

describe("integration readiness", () => {
  it("requires both server-side storage services before enabling uploads", () => {
    const status = getIntegrationStatus({
      supabaseAuthConfigured: true,
      supabaseServerConfigured: true,
      privateR2Configured: false,
      aiProviderConfigured: false,
      aiWorkerReady: false,
      razorpayTestCredentialsPresent: false,
      checkoutVerified: false,
    });
    expect(status.uploadReady).toBe(false);
  });

  it("does not treat an AI key or payment test credentials as runtime readiness", () => {
    const status = getIntegrationStatus({
      supabaseAuthConfigured: true,
      supabaseServerConfigured: true,
      privateR2Configured: true,
      aiProviderConfigured: true,
      aiWorkerReady: false,
      razorpayTestCredentialsPresent: true,
      checkoutVerified: false,
    });
    expect(status.uploadReady).toBe(true);
    expect(status.aiReady).toBe(false);
    expect(status.processingReady).toBe(false);
    expect(status.paymentsReady).toBe(false);
  });

  it("marks optional integrations ready only after their runtime checks pass", () => {
    const status = getIntegrationStatus({
      supabaseAuthConfigured: true,
      supabaseServerConfigured: true,
      privateR2Configured: true,
      aiProviderConfigured: true,
      aiWorkerReady: true,
      razorpayTestCredentialsPresent: true,
      checkoutVerified: true,
    });
    expect(status.aiReady).toBe(true);
    expect(status.processingReady).toBe(true);
    expect(status.paymentsReady).toBe(true);
  });

  it("requires successful read-only Supabase and R2 checks before exposing upload", () => {
    const configured = getIntegrationStatus({
      supabaseAuthConfigured: true,
      supabaseServerConfigured: true,
      privateR2Configured: true,
      aiProviderConfigured: false,
      aiWorkerReady: false,
      razorpayTestCredentialsPresent: false,
      checkoutVerified: false,
    });

    expect(withServerServiceChecks(configured, {
      supabaseServerAccessVerified: true,
      privateR2AccessVerified: false,
    }).uploadReady).toBe(false);
    const checked = withServerServiceChecks(configured, {
      supabaseServerAccessVerified: true,
      privateR2AccessVerified: true,
    });
    expect(checked.uploadReady).toBe(true);
    expect(checked.processingReady).toBe(false);
  });
});
