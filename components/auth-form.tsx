"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Mode = "signup" | "login" | "verify" | "recovery";
export function AuthForm({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [phone, setPhone] = useState(""); const [code, setCode] = useState(""); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const router = useRouter();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, phone, code }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error?.message || data.error || "The request could not be completed.");
      setMessage(data.message || "Check your email or phone for the next step."); if (data.redirect) router.push(data.redirect);
    } catch (e) { setError(e instanceof Error ? e.message : "The request could not be completed."); } finally { setBusy(false); }
  }
  const verify = mode === "verify"; const recovery = mode === "recovery";
  return <form className="auth-card" onSubmit={submit}>
    <span className="page-eyebrow">{verify ? "Mobile verification" : recovery ? "Account recovery" : "Your workspace"}</span>
    <h1>{mode === "signup" ? "Create your account" : mode === "login" ? "Welcome back" : verify ? "Verify your mobile" : "Reset your password"}</h1>
    <p>{verify ? "Enter your mobile number to receive a verification code. A verified number can claim only one free trial." : recovery ? "Enter your account email and we’ll send a secure recovery link." : "Your account keeps your uploads, jobs and generated clips private."}</p>
    {mode !== "verify" && <label className="field"><span>Email address</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>}
    {(mode === "signup" || mode === "login") && <label className="field"><span>Password</span><input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 10 characters" /></label>}
    {(verify || mode === "signup") && <label className="field"><span>Mobile number</span><input type="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91…" /><small className="field-hint">Use international format. Carrier charges may apply.</small></label>}
    {verify && <label className="field"><span>Verification code</span><input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter the code" /></label>}
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message}</p>}
    <button className="button button-primary button-full" disabled={busy}>{busy ? "Please wait…" : verify ? (code ? "Verify number" : "Send code") : recovery ? "Send recovery link" : mode === "signup" ? "Create account" : "Log in"}</button>
    <div className="auth-switch">{mode === "login" ? <>New here? <Link href="/signup">Create an account</Link><br /><Link href="/forgot-password">Forgot password?</Link></> : mode === "signup" ? <>Already have an account? <Link href="/login">Log in</Link></> : <Link href="/login">Back to login</Link>}</div>
  </form>;
}
