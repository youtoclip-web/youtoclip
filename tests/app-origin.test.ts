import { describe, expect, it } from "vitest";
import { isAllowedApiOrigin, resolveAppBaseUrl } from "@/lib/app-origin";

describe("deployment app origin handling", () => {
  it("uses the current Vercel preview URL for email callbacks", () => {
    expect(resolveAppBaseUrl({
      configuredAppUrl: "http://localhost:3000",
      vercelUrl: "youtoclip-git-review-a1b2.vercel.app",
      vercelEnvironment: "preview",
      isVercel: true,
      production: true,
    })).toBe("https://youtoclip-git-review-a1b2.vercel.app");
  });

  it("allows the current Vercel preview origin while rejecting localhost in production", () => {
    expect(isAllowedApiOrigin("https://youtoclip-git-review-a1b2.vercel.app", {
      configuredAppUrl: "http://localhost:3000",
      vercelUrl: "youtoclip-git-review-a1b2.vercel.app",
      production: true,
    })).toBe(true);
    expect(isAllowedApiOrigin("http://localhost:3000", {
      configuredAppUrl: "http://localhost:3000",
      vercelUrl: "youtoclip-git-review-a1b2.vercel.app",
      production: true,
    })).toBe(false);
  });

  it("rejects missing and unrelated origins", () => {
    const options = { configuredAppUrl: "https://youtoclip.example", vercelUrl: undefined, production: true };
    expect(isAllowedApiOrigin(null, options)).toBe(false);
    expect(isAllowedApiOrigin("https://attacker.example", options)).toBe(false);
  });

  it("keeps local development on the configured localhost origin", () => {
    expect(isAllowedApiOrigin("http://localhost:3000", {
      configuredAppUrl: "http://localhost:3000",
      vercelUrl: undefined,
      production: false,
    })).toBe(true);
  });
});
