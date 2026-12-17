"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PhoneNumberField } from "@/components/phone-number-field";
import { authResponseErrorMessage } from "@/lib/auth-feedback";

type Mode = "signup" | "login" | "recovery";

export function AuthForm({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function post(path: string, body: Record<string, string>) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) throw new Error(authResponseErrorMessage(data));
    if (!data || typeof data !== "object") {
      throw new Error("The server returned an invalid response. Please try again.");
    }
    return data as { message?: string; redirect?: string; emailOtpRequested?: boolean };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      let data: { message?: string; redirect?: string; emailOtpRequested?: boolean };
      if (mode === "signup" && signupOtpSent) {
        data = await post("/api/auth/verify-email", { action: "verify", email, token: emailCode });
      } else {
        const body: Record<string, string> = mode === "signup"
          ? { email, password, phone }
          : mode === "login"
            ? { email, password }
            : { email };
        data = await post(`/api/auth/${mode}`, body);
        if (mode === "signup") {
          if (data.emailOtpRequested !== true) {
            throw new Error("Supabase did not confirm the email code request. Please try again.");
          }
          setSignupOtpSent(true);
          setMessage(`${data.message || "Supabase accepted the email confirmation code request."} Phone numbers are never used for OTP.`);
          setEmailCode("");
          return;
        }
      }

      setMessage(data.message || "The request was completed.");
      if (data.redirect) router.push(data.redirect);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function resendSignupCode() {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const data = await post("/api/auth/verify-email", { action: "resend", email });
      if (data.emailOtpRequested !== true) {
        throw new Error("Supabase did not confirm the email code request. Please try again.");
      }
      setMessage(`${data.message || "Supabase accepted the new email confirmation code request."} No phone or SMS code is used.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A new confirmation OTP could not be requested.");
    } finally {
      setBusy(false);
    }
  }

  const showingSignupCode = mode === "signup" && signupOtpSent;

  return (
    <form className="auth-card" onSubmit={submit}>
      <span className="page-eyebrow">{mode === "recovery" ? "Account recovery" : "Your workspace"}</span>
      <h1>
        {showingSignupCode
          ? "Verify your email"
          : mode === "signup"
            ? "Create your account"
            : mode === "login"
              ? "Welcome back"
              : "Reset your password"}
      </h1>
      <p>
        {showingSignupCode
          ? `A 6-digit OTP was sent to your email address, ${email}. Enter it here to verify your account. Phone numbers are never used for OTP.`
          : mode === "signup"
            ? "Register with your email, password and phone number. Email OTP is the only verification channel; the phone number is used only to limit free-trial eligibility."
            : mode === "login"
              ? "Log in with your email address and password."
              : "Enter your account email and we’ll send a secure recovery link."}
      </p>

      <label className="field">
        <span>Email address</span>
        <input
          type="email"
          autoComplete="email"
          required
          readOnly={showingSignupCode}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />
      </label>

      {((mode === "signup" && !signupOtpSent) || mode === "login") && (
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={mode === "signup" ? 10 : undefined}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={mode === "signup" ? "At least 10 characters" : "Your password"}
          />
        </label>
      )}

      {mode === "signup" && !signupOtpSent && (
        <div className="field">
          <span>Mobile number</span>
          <PhoneNumberField value={phone} onChange={setPhone} />
        </div>
      )}

      {showingSignupCode && (
        <label className="field">
          <span>Email confirmation OTP</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={emailCode}
            onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="6-digit code from your email"
          />
        </label>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-success" role="status">{message}</p>}

      <button className="button button-primary button-full" disabled={busy}>
        {busy
          ? "Please wait…"
          : showingSignupCode
            ? "Verify email and start free trial"
            : mode === "signup"
              ? "Create account"
              : mode === "login"
                ? "Log in"
                : "Send recovery link"}
      </button>

      {showingSignupCode && (
        <button className="auth-secondary-action" type="button" disabled={busy} onClick={resendSignupCode}>
          Resend email OTP
        </button>
      )}

      <div className="auth-switch">
        {mode === "login" ? (
          <>
            New here? <Link href="/signup">Create an account</Link><br />
            <Link href="/forgot-password">Forgot password?</Link>
          </>
        ) : mode === "signup" ? (
          <>Already have an account? <Link href="/login">Log in</Link></>
        ) : (
          <Link href="/login">Back to login</Link>
        )}
      </div>
    </form>
  );
}
