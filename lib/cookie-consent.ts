export const COOKIE_CONSENT_KEY = "youtoclip-cookie-consent-v1";
export const COOKIE_CONSENT_CHANGED_EVENT = "youtoclip:cookie-consent-changed";
export const OPEN_COOKIE_SETTINGS_EVENT = "youtoclip:open-cookie-settings";

export type CookieConsentChoice = { version: 1; optional: boolean };

export function parseCookieConsent(value: string | null): CookieConsentChoice | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as Record<string, unknown>;
    if (candidate.version !== 1 || typeof candidate.optional !== "boolean") return null;
    return { version: 1, optional: candidate.optional };
  } catch {
    return null;
  }
}

export function serializeCookieConsent(optional: boolean) {
  return JSON.stringify({ version: 1, optional } satisfies CookieConsentChoice);
}
