import { describe, expect, it } from "vitest";
import {
  isOwnedJobClipObjectKey,
  isOwnedOriginalObjectKey,
  mediaCleanupCutoff,
  MEDIA_RETENTION_MS,
} from "@/lib/worker/retention";

describe("worker media retention", () => {
  it("starts cleanup eligibility ten minutes after the completion timestamp", () => {
    const now = Date.parse("2026-12-16T12:00:00.000Z");
    expect(MEDIA_RETENTION_MS).toBe(10 * 60 * 1000);
    expect(mediaCleanupCutoff(now)).toBe("2026-12-16T11:50:00.000Z");
  });

  it("accepts only an original object key under the same user's originals prefix", () => {
    expect(isOwnedOriginalObjectKey("user-a", "users/user-a/originals/video.mp4")).toBe(true);
    expect(isOwnedOriginalObjectKey("user-a", "users/user-b/originals/video.mp4")).toBe(false);
    expect(isOwnedOriginalObjectKey("user-a", "users/user-a/originals/nested/video.mp4")).toBe(false);
  });

  it("accepts only clip keys owned by the same user and job", () => {
    expect(isOwnedJobClipObjectKey("user-a", "job-a", "users/user-a/clips/job-a/01.mp4")).toBe(true);
    expect(isOwnedJobClipObjectKey("user-a", "job-a", "users/user-b/clips/job-a/01.mp4")).toBe(false);
    expect(isOwnedJobClipObjectKey("user-a", "job-a", "users/user-a/clips/job-b/01.mp4")).toBe(false);
    expect(isOwnedJobClipObjectKey("user-a", "job-a", "users/user-a/clips/job-a/nested/01.mp4")).toBe(false);
  });
});
