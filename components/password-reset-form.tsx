"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function PasswordResetForm() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "The password could not be changed.");
      setMessage(data.message || "Password updated.");
      router.push(data.redirect || "/dashboard");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The password could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="auth-card" onSubmit={submit}>
    <span className="page-eyebrow">Account recovery</span>
    <h1>Choose a new password</h1>
    <label className="field"><span>New password</span><input type="password" minLength={10} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="form-success" role="status">{message}</p>}
    <button className="button button-primary button-full" disabled={busy}>{busy ? "Saving…" : "Update password"}</button>
  </form>;
}
