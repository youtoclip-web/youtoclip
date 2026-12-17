export type AuthFailureOperation = "create-user" | "send-email-otp";

export type SafeAuthFailure = {
  status: number;
  code: string;
  message: string;
};

type ErrorMetadata = {
  code?: string;
  status?: number;
  name?: string;
  message?: string;
};

function errorMetadata(error: unknown): ErrorMetadata {
  if (!error || typeof error !== "object") return {};
  const candidate = error as Record<string, unknown>;
  const code = typeof candidate.code === "string" && /^[a-z0-9_-]{1,80}$/i.test(candidate.code)
    ? candidate.code.toLowerCase()
    : undefined;
  const status = typeof candidate.status === "number" && Number.isInteger(candidate.status)
    ? candidate.status
    : undefined;
  const name = typeof candidate.name === "string" && /^[a-z0-9_.-]{1,60}$/i.test(candidate.name)
    ? candidate.name
    : undefined;
  const message = typeof candidate.message === "string" ? candidate.message : undefined;
  return { code, status, name, message };
}

export function isExistingEmailError(error: unknown) {
  const details = errorMetadata(error);
  return details.code === "email_exists"
    || details.code === "user_already_exists"
    || (details.status === 422 && /user already (?:registered|exists)/i.test(details.message || ""));
}

export function safeAuthFailure(error: unknown, operation: AuthFailureOperation): SafeAuthFailure {
  const { code } = errorMetadata(error);
  switch (code) {
    case "email_address_not_authorized":
      return {
        status: 403,
        code: "EMAIL_RECIPIENT_NOT_AUTHORIZED",
        message: "Supabase's current email sender is not authorized for this address. Use an authorized test address or configure custom SMTP.",
      };
    case "over_email_send_rate_limit":
      return {
        status: 429,
        code: "EMAIL_SEND_RATE_LIMITED",
        message: "Supabase's email sending limit was reached. Wait before requesting another code.",
      };
    case "over_request_rate_limit":
      return {
        status: 429,
        code: "AUTH_REQUEST_RATE_LIMITED",
        message: "Too many authentication requests. Wait before trying again.",
      };
    case "email_provider_disabled":
    case "provider_disabled":
      return {
        status: 503,
        code: "EMAIL_PROVIDER_DISABLED",
        message: "Email confirmation is unavailable because the Supabase email provider is disabled.",
      };
    case "signup_disabled":
      return {
        status: 503,
        code: "SIGNUP_DISABLED",
        message: "New account registration is disabled in Supabase Auth.",
      };
    case "weak_password":
      return {
        status: 400,
        code: "WEAK_PASSWORD",
        message: "Choose a stronger password that meets Supabase's password requirements.",
      };
    case "email_address_invalid":
      return {
        status: 400,
        code: "INVALID_EMAIL",
        message: "Enter a valid email address.",
      };
    case "bad_jwt":
    case "invalid_api_key":
    case "not_admin":
    case "no_authorization":
      return {
        status: 503,
        code: "SUPABASE_SERVER_AUTH_FAILED",
        message: "Supabase server authorization failed. Check that the server is configured for the expected project.",
      };
    case "email_exists":
    case "user_already_exists":
      return {
        status: 409,
        code: "EMAIL_OTP_NOT_ACCEPTED",
        message: "Supabase did not accept a new confirmation request. If you already confirmed this email, log in; otherwise try requesting a new code.",
      };
    default:
      return operation === "create-user"
        ? {
            status: 503,
            code: "ACCOUNT_CREATION_FAILED",
            message: "Supabase could not create the account. Try again later.",
          }
        : {
            status: 503,
            code: "EMAIL_OTP_REQUEST_FAILED",
            message: "Supabase did not accept the email confirmation request. Check the email provider configuration or try again later.",
          };
  }
}

/** Logs only allow-listed metadata. Never include the Supabase error message or request body. */
export function logAuthFailure(event: string, error: unknown) {
  const { code, status, name } = errorMetadata(error);
  console.error(JSON.stringify({
    event,
    provider_code: code || "unknown",
    provider_status: status ?? null,
    error_name: name || "Error",
  }));
}
