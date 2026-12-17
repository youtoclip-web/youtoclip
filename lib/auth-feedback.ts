const fallbackMessage = "The request could not be completed. Please try again.";

export function authResponseErrorMessage(payload: unknown) {
  if (!payload || typeof payload !== "object") return fallbackMessage;
  const error = (payload as { error?: unknown }).error;
  if (!error || typeof error !== "object") return fallbackMessage;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && message.trim() ? message : fallbackMessage;
}
