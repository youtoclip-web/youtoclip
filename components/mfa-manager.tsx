"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

type Factor = { id: string; friendly_name?: string | null; status: string };

async function request<T>(path: string, body?: Record<string, string>): Promise<T> {
  const response = await fetch(path, {
    ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "The security request could not be completed.");
  return data as T;
}

export function MfaManager() {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [qr, setQr] = useState("");
  const [factorId, setFactorId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const refreshFactors = useCallback(async () => {
    try {
      const data = await request<{ factors: Factor[] }>("/api/auth/mfa");
      setFactors(data.factors || []);
      setError("");
    } catch {
      setError("Could not read security factors.");
    }
  }, []);

  useEffect(() => {
    const initialize = window.setTimeout(() => void refreshFactors(), 0);
    return () => window.clearTimeout(initialize);
  }, [refreshFactors]);

  async function enroll() {
    setBusy(true);
    setError("");
    try {
      const data = await request<{ factorId: string; qrCode: string }>("/api/auth/mfa", { action: "enroll" });
      setFactorId(data.factorId);
      setQr(data.qrCode.startsWith("<svg") ? `data:image/svg+xml,${encodeURIComponent(data.qrCode)}` : data.qrCode);
      setMessage("Scan this QR code with an authenticator app, then enter its current code.");
    } catch {
      setError("Could not enroll an authenticator. Confirm Supabase MFA settings.");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!factorId) return;
    setBusy(true);
    setError("");
    try {
      const challenge = await request<{ challengeId: string }>("/api/auth/mfa", { action: "challenge", factorId });
      const result = await request<{ message: string }>("/api/auth/mfa", { action: "verify", factorId, challengeId: challenge.challengeId, code });
      setQr("");
      setFactorId("");
      setCode("");
      setMessage(result.message || "Multi-factor authentication is enabled.");
      await refreshFactors();
    } catch {
      setError("That authenticator code was not accepted.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this authenticator factor? Admin access requires MFA.")) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ message: string }>("/api/auth/mfa", { action: "unenroll", factorId: id });
      setMessage(result.message || "Authenticator factor removed.");
      await refreshFactors();
    } catch {
      setError("Could not remove this factor.");
    } finally {
      setBusy(false);
    }
  }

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

