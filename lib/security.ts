import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export function newRequestId() {
  return randomUUID();
}

export function phoneDigest(phone: string, secret: string) {
  const normalized = phone.replace(/[\s()-]/g, "");
  return createHmac("sha256", secret).update(normalized).digest("hex");
}

export function constantTimeEqual(left: string, right: string) {
  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sanitizeFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "video";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "video";
}
