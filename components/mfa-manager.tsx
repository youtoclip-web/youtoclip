"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Factor = { id: string; friendly_name?: string | null; status: string };

export function MfaManager() {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [qr, setQr] = useState("");
  const [factorId, setFactorId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  async function refreshFactors() {
    if (!supabase) return;
    const { data, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) {
      setError("Could not read security factors.");
      return;
    }
    setFactors(data.totp || []);
  }

  useEffect(() => {
    if (!supabase) return;
    let current = true;
    void supabase.auth.mfa.listFactors().then(({ data, error: listError }) => {
      if (!current) return;
      if (listError) setError("Could not read security factors.");
      else setFactors(data.totp || []);
    });
    return () => { current = false; };
  }, [supabase]);

  async function enroll() {
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "YouToClip authenticator" });
    setBusy(false);
    if (enrollError || !data.totp) {
      setError("Could not enroll an authenticator. Confirm Supabase MFA settings.");
      return;
    }
    setFactorId(data.id);
    setQr(data.totp.qr_code.startsWith("<svg") ? `data:image/svg+xml,${encodeURIComponent(data.totp.qr_code)}` : data.totp.qr_code);
    setMessage("Scan this QR code with an authenticator app, then enter its current code.");
  }

  async function verify() {
    if (!supabase || !factorId) return;
    setBusy(true);
    setError("");
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
    if (challengeError) {
      setBusy(false);
      setError("Could not start the verification challenge.");
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code });
    setBusy(false);
    if (verifyError) {
      setError("That authenticator code was not accepted.");
      return;
    }
    setQr("");
    setFactorId("");
    setCode("");
    setMessage("Multi-factor authentication is enabled.");
    await refreshFactors();
  }

  async function remove(id: string) {
    if (!supabase || !window.confirm("Remove this authenticator factor? Admin access requires MFA.")) return;
    setBusy(true);
    const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId: id });
    setBusy(false);
    if (removeError) {
      setError("Could not remove this factor.");
      return;
    }
    setMessage("Authenticator factor removed.");
    await refreshFactors();
  }

  if (!supabase) return <p className="form-error">Supabase project configuration is not available.</p>;
  const verified = factors.filter((factor) => factor.status === "verified");

  return (
    <div className="panel-card">
      <h2>Authenticator app</h2>
      <p className="field-hint">Multi-factor authentication adds a second sign-in check. Admin access requires an AAL2 verified session by default.</p>
      {verified.map((factor) => (
        <div className="job-row" key={factor.id}>
          <div className="job-icon">✓</div>
          <div><strong>{factor.friendly_name || "Authenticator"}</strong><small>Verified TOTP factor</small></div>
          <button className="button button-outline" disabled={busy} onClick={() => void remove(factor.id)}>Remove</button>
        </div>
      ))}
      {!factorId && <button className="button button-primary" disabled={busy || verified.length > 0} onClick={() => void enroll()}>{busy ? "Please wait…" : "Set up authenticator"}</button>}
      {qr && (
        <div className="settings-grid" style={{ marginTop: 16 }}>
          <div><Image src={qr} alt="Authenticator enrollment QR code" width={220} height={220} unoptimized /></div>
          <form onSubmit={(event) => { event.preventDefault(); void verify(); }}>
            <label className="field"><span>6-digit authenticator code</span><input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={8} required /></label>
            <button className="button button-primary" disabled={busy || code.length < 6}>{busy ? "Verifying…" : "Verify and enable MFA"}</button>
          </form>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-success" role="status">{message}</p>}
    </div>
  );
}

