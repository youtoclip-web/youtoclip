import { describe, expect, it } from "vitest";
import { canPurchase, getPlan, getPlans, validateClipCount, validateVideoDuration } from "@/lib/domain/plans";

describe("central plan rules", () => {
  it("keeps unconfirmed offers disabled", () => {
    expect(canPurchase("pass_24h")).toBe(false);
    expect(canPurchase("two_video_199")).toBe(false);
  });

  it("defines the weekly one-time limits", () => {
    const weekly = getPlan("weekly_499");
    expect(weekly.priceInr).toBe(499);
    expect(weekly.maxUploads).toBe(14);
    expect(weekly.maxUploadsPerRolling24h).toBe(2);
    expect(weekly.maxClipsTotal).toBe(70);
    expect(weekly.maxDurationSeconds).toBe(1800);
    expect(weekly.durationLabel).toContain("30 minutes");
  });

  it("enforces trial and package clip choices", () => {
    expect(validateClipCount("free_trial", 5)).toBe(true);
    expect(validateClipCount("free_trial", 6)).toBe(false);
    expect(validateClipCount("two_video_199", 10)).toBe(true);
    expect(validateClipCount("two_video_199", 11)).toBe(false);
    expect(validateClipCount("weekly_499", 0)).toBe(false);
  });

  it("keeps the intended zero-price free trial limits", () => {
    const trial = getPlan("free_trial");
    expect(trial.priceInr).toBe(0);
    expect(trial.maxUploads).toBe(3);
    expect(trial.maxUploadsPerKolkataDay).toBe(1);
    expect(trial.maxDurationSeconds).toBe(900);
    expect(trial.clipsPerVideo).toBe(5);
    expect(trial.maxClipsTotal).toBe(15);
    expect(trial.adSupported).toBe(true);
  });

  it("enforces configured video duration and disables plans without one", () => {
    expect(validateVideoDuration("free_trial", 900)).toBe(true);
    expect(validateVideoDuration("free_trial", 901)).toBe(false);
    expect(validateVideoDuration("pass_24h", 60)).toBe(false);
    const configuredPass = getPlans(45 * 60).find((p) => p.code === "pass_24h");
    expect(configuredPass?.purchasable).toBe(true);
    expect(configuredPass?.maxDurationSeconds).toBe(2700);
  });
});
