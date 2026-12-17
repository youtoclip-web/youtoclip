"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  COOKIE_CONSENT_CHANGED_EVENT,
  COOKIE_CONSENT_KEY,
  OPEN_COOKIE_SETTINGS_EVENT,
  parseCookieConsent,
  serializeCookieConsent,
  type CookieConsentChoice,
} from "@/lib/cookie-consent";

function readChoice() {
  try { return parseCookieConsent(window.localStorage.getItem(COOKIE_CONSENT_KEY)); }
  catch { return null; }
}

export function useOptionalCookiesAllowed() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const update = () => setAllowed(readChoice()?.optional === true);
    update();
    window.addEventListener(COOKIE_CONSENT_CHANGED_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_CHANGED_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return allowed;
}

export function CookieConsent() {
  const [choice, setChoice] = useState<CookieConsentChoice | null>(null);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const initialize = window.setTimeout(() => {
      setChoice(readChoice());
      setReady(true);
    }, 0);
    const open = () => setEditing(true);
    const sync = () => setChoice(readChoice());
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, open);
    window.addEventListener("storage", sync);
    return () => {
      window.clearTimeout(initialize);
      window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, open);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function save(optional: boolean) {
    const next = { version: 1 as const, optional };
    setChoice(next);
    setEditing(false);
    try { window.localStorage.setItem(COOKIE_CONSENT_KEY, serializeCookieConsent(optional)); }
    catch { /* The in-memory choice still applies until this page is closed. */ }
    window.dispatchEvent(new Event(COOKIE_CONSENT_CHANGED_EVENT));
  }

  if (!ready) return null;
  if (choice && !editing) {
    return <button className="cookie-settings-trigger" type="button" onClick={() => setEditing(true)}>Cookie settings</button>;
  }

  return (
    <section className="cookie-consent" role="dialog" aria-modal="false" aria-labelledby="cookie-consent-title">
      <h2 id="cookie-consent-title">Your cookie choices</h2>
      <p>Essential session and security cookies are always on. Optional cookies support enabled third-party features only after you allow them. Analytics is not configured.</p>
      <div className="cookie-consent-links">
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/cookie-policy">Cookie Policy</Link>
      </div>
      <div className="cookie-consent-actions">
        <button type="button" data-choice="accept" onClick={() => save(true)}>Allow optional cookies</button>
        <button type="button" data-choice="reject" onClick={() => save(false)}>Reject optional cookies</button>
      </div>
    </section>
  );
}
