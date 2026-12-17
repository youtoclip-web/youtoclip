import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const wizard = readFileSync(new URL("../components/upload-wizard.tsx", import.meta.url), "utf8");
const authForm = readFileSync(new URL("../components/auth-form.tsx", import.meta.url), "utf8");

describe("free plan and registration UI requirements", () => {
  it("defaults uploads to five clips and preserves the one-to-five selector", () => {
    expect(wizard).toMatch(/useState\(FREE_TRIAL_CLIPS_PER_VIDEO\)/);
    expect(wizard).toMatch(/@\/lib\/domain\/plan-limits/);
    expect(wizard).not.toMatch(/@\/lib\/domain\/plans/);
    expect(wizard).toMatch(/<option value=\{5\}>5 clips<\/option>/);
    expect(wizard).toMatch(/<option value=\{1\}>1 clip<\/option>/);
  });

  it("registers with email, password and +91-default phone while login remains email/password", () => {
    expect(authForm).toMatch(/mode === "signup"\s*\? \{ email, password, phone \}/);
    expect(authForm).toMatch(/mode === "login"\s*\? \{ email, password \}/);
    expect(authForm).toMatch(/OTP was sent to your email address/);
    expect(authForm).not.toMatch(/loginOtpMode|Sign in with an email code|phoneCode|SMS OTP/i);
  });
});
