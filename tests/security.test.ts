import { describe, expect, it } from "vitest";
import { constantTimeEqual, phoneDigest, sanitizeFileName } from "@/lib/security";

describe("security helpers", () => {
  it("stores a stable keyed phone digest without the raw number", () => {
    const digest = phoneDigest("+91 (98765) 43210", "test-only-secret");
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).toBe(phoneDigest("+919876543210", "test-only-secret"));
    expect(digest).not.toBe(phoneDigest("+919876543210", "another-secret"));
    expect(digest).not.toContain("9876543210");
  });

  it("compares values without accepting different lengths or contents", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("a", "aa")).toBe(false);
  });

  it("removes paths and unsupported characters from file names", () => {
    expect(sanitizeFileName("../../My Video?.mp4")).toBe("My_Video_.mp4");
    expect(sanitizeFileName("")).toBe("video");
  });
});
