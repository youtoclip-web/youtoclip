import { describe, expect, it } from "vitest";
import { parseCookieConsent, serializeCookieConsent } from "@/lib/cookie-consent";

describe("optional cookie consent storage", () => {
  it("round trips both accept and reject choices", () => {
    expect(parseCookieConsent(serializeCookieConsent(true))).toEqual({ version: 1, optional: true });
    expect(parseCookieConsent(serializeCookieConsent(false))).toEqual({ version: 1, optional: false });
  });

  it("does not accept malformed or unknown consent versions", () => {
    expect(parseCookieConsent(null)).toBeNull();
    expect(parseCookieConsent("not-json")).toBeNull();
    expect(parseCookieConsent(JSON.stringify({ version: 2, optional: true }))).toBeNull();
    expect(parseCookieConsent(JSON.stringify({ version: 1, optional: "yes" }))).toBeNull();
  });
});
