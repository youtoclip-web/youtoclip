"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Mode = "signup" | "login" | "verify" | "recovery";

export function AuthForm({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const [loginOtpMode, setLoginOtpMode] = useState(false);
  const [loginOtpSent, setLoginOtpSent] = useState(false);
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
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || data.error || "The request could not be completed.");
    return data;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      let data: { message?: string; redirect?: string };
      if (mode === "signup" && signupOtpSent) {
        data = await post("/api/auth/verify-email", { action: "verify", email, token: emailCode });
      } else if (mode === "login" && loginOtpMode) {
        data = await post("/api/auth/email-otp", {
          action: loginOtpSent ? "verify" : "send",
          email,
          token: emailCode,
        });
        if (!loginOtpSent) setLoginOtpSent(true);
      } else {
        data = await post(`/api/auth/${mode}`, { email, password, phone, code: phoneCode });
        if (mode === "signup") setSignupOtpSent(true);
      }

      setMessage(data.message || "Check your email or phone for the next step.");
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
      setMessage(data.message || "A new confirmation code has been sent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A new confirmation code could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  const verify = mode === "verify";
  const recovery = mode === "recovery";
  const showingSignupCode = mode === "signup" && signupOtpSent;
  const showingLoginCode = mode === "login" && loginOtpMode && loginOtpSent;
  const showingEmailCode = showingSignupCode || showingLoginCode;

  return (
    <form className="auth-card" onSubmit={submit}>
      <span className="page-eyebrow">
        {verify ? "Mobile verification" : recovery ? "Account recovery" : "Your workspace"}
      </span>
      <h1>
        {showingSignupCode
          ? "Verify your email"
          : mode === "signup"
            ? "Create your account"
            : mode === "login"
              ? "Welcome back"
              : verify
                ? "Verify your mobile"
                : "Reset your password"}
      </h1>
      <p>
        {showingSignupCode
          ? `Enter the 6-digit code sent to ${email} to finish creating your account.`
          : mode === "login" && loginOtpMode
            ? loginOtpSent
              ? `Enter the 6-digit sign-in code sent to ${email}.`
              : "Get a one-time sign-in code by email. This will not create a new account."
            : verify
              ? "Enter your mobile number to receive a verification code. A verified number can claim only one free trial."
              : recovery
                ? "Enter your account email and we’ll send a secure recovery link."
                : "Your account keeps your uploads, jobs and generated clips private."}
      </p>

      {mode !== "verify" && (
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="email"
            required
            readOnly={showingEmailCode}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
      )}

      {((mode === "signup" && !signupOtpSent) || (mode === "login" && !loginOtpMode)) && (
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={10}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 10 characters"
          />
        </label>
      )}

      {((mode === "signup" && !signupOtpSent) || verify) && (
        <label className="field">
          <span>Mobile number</span>
          <input
            type="tel"
            autoComplete="tel"
            required
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+91…"
          />
          <small className="field-hint">Use international format. Carrier charges may apply.</small>
        </label>
      )}

      {verify && (
        <label className="field">
          <span>Verification code</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            value={phoneCode}
            onChange={(event) => setPhoneCode(event.target.value)}
            placeholder="Enter the code"
          />
        </label>
      )}

      {showingEmailCode && (
        <label className="field">
          <span>{showingSignupCode ? "Email confirmation code" : "Email sign-in code"}</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={emailCode}
            onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="6-digit code"
          />
        </label>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-success" role="status">{message}</p>}

      <button className="button button-primary button-full" disabled={busy}>
        {busy
          ? "Please wait…"
          : showingSignupCode
            ? "Verify email"
            : mode === "login" && loginOtpMode
              ? loginOtpSent
                ? "Verify and sign in"
                : "Send sign-in code"
              : verify
                ? phoneCode ? "Verify number" : "Send code"
                : recovery
                  ? "Send recovery link"
                  : mode === "signup"
                    ? "Create account"
                    : "Log in"}
      </button>

      {showingSignupCode && (
        <button className="auth-secondary-action" type="button" disabled={busy} onClick={resendSignupCode}>
          Resend confirmation code
        </button>
      )}

      {mode === "login" && !loginOtpSent && (
        <button
          className="auth-secondary-action"
          type="button"
          onClick={() => {
            setError("");
            setMessage("");
            setEmailCode("");
            setLoginOtpMode((enabled) => !enabled);
          }}
        >
          {loginOtpMode ? "Use password instead" : "Sign in with an email code"}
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