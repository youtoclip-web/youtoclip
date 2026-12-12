"use client";

import { useEffect } from "react";

declare global {
  interface Window { adsbygoogle?: Array<Record<string, never>> }
}

export function TrialAd({ enabled, provider, publisherId, slotId }: { enabled: boolean; provider: string | null; publisherId: string | null; slotId: string | undefined }) {
  const configured = enabled && provider === "google_adsense" && Boolean(publisherId && slotId);

  useEffect(() => {
    if (!configured || !publisherId) return;
    const selector = "script[data-youtoclip-adsense]";
    let script = document.querySelector<HTMLScriptElement>(selector);
    const render = () => {
      try { (window.adsbygoogle ||= []).push({}); } catch { /* Provider may reject a duplicate slot render. */ }
    };
    if (script) {
      if (script.dataset.loaded === "true") render();
      else script.addEventListener("load", render, { once: true });
      return;
    }
    script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.youtoclipAdsense = "true";
    script.addEventListener("load", () => { script!.dataset.loaded = "true"; render(); }, { once: true });
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`;
    document.head.appendChild(script);
  }, [configured, publisherId]);

  return <aside className="trial-ad panel-card" aria-label="Advertisement">
    <span className="page-eyebrow">ADVERTISEMENT · FREE TRIAL</span>
    {configured
      ? <ins className="adsbygoogle" style={{ display: "block", minHeight: 90 }} data-ad-client={publisherId!} data-ad-slot={slotId!} data-ad-format="auto" data-full-width-responsive="true" />
      : <p className="field-hint">Trial ads are not active because an approved ad provider and slot are not configured.</p>}
  </aside>;
}
