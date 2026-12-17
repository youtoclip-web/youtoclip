export const MEDIA_RETENTION_MS = 10 * 60 * 1000;

export function mediaCleanupCutoff(now = Date.now()) {
  return new Date(now - MEDIA_RETENTION_MS).toISOString();
}

export function isOwnedOriginalObjectKey(userId: string, objectKey: string) {
  const prefix = `users/${userId}/originals/`;
  const name = objectKey.startsWith(prefix) ? objectKey.slice(prefix.length) : "";
  return Boolean(name && !name.includes("/") && name !== "." && name !== "..");
}

export function isOwnedJobClipObjectKey(userId: string, jobId: string, objectKey: string) {
  const prefix = `users/${userId}/clips/${jobId}/`;
  const name = objectKey.startsWith(prefix) ? objectKey.slice(prefix.length) : "";
  return Boolean(name && !name.includes("/") && name.endsWith(".mp4"));
}
