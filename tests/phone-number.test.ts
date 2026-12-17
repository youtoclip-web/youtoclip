import { describe, expect, it } from "vitest";
import { indianNationalNumber, normalizePhoneNumber } from "@/lib/phone-number";

describe("phone number normalization", () => {
  it("normalizes Indian national input to E.164 without asking the user to type +91", () => {
    expect(indianNationalNumber("98765 43210")).toBe("9876543210");
    expect(normalizePhoneNumber("98765 43210")).toBe("+919876543210");
  });

  it("accepts a single +91 prefix without duplicating it", () => {
    expect(normalizePhoneNumber("+91 98765-43210")).toBe("+919876543210");
    expect(normalizePhoneNumber("919876543210")).toBe("+919876543210");
    expect(normalizePhoneNumber("+91+91 9876543210")).toBeNull();
  });

  it("validates Indian mobile ranges and malformed lengths", () => {
    expect(normalizePhoneNumber("5876543210")).toBeNull();
    expect(normalizePhoneNumber("987654321")).toBeNull();
    expect(normalizePhoneNumber("98765432101")).toBeNull();
  });

  it("preserves valid international E.164 input", () => {
    expect(normalizePhoneNumber("+442012345678")).toBe("+442012345678");
    expect(normalizePhoneNumber("00442012345678")).toBe("+442012345678");
  });
});
