import "server-only";
import { NextRequest } from "next/server";
import { createHmac, randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";

const windows = new Map<string, { count: number; resetAt: number }>();
const localRateLimitSecret = randomUUID();
let localOperations = 0;

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; reason: "limited" }
  | { allowed: false; reason: "unavailable"; errorCode?: string; status?: number };

function errorMetadata(error: unknown) {
  if (!error || typeof error !== "object") return {};
  const candidate = error as Record<string, unknown>;
  const errorCode = typeof candidate.code === "string" && /^[a-z0-9_-]{1,80}$/i.test(candidate.code)
    ? candidate.code
    : undefined;
  const status = typeof candidate.status === "number" && Number.isInteger(candidate.status)
    ? candidate.status
    : undefined;
  return { errorCode, status };
}

export async function rateLimitDecision(request: NextRequest, name: string, max = 30, windowMs = 60_000, identity?: string): Promise<RateLimitDecision> {
  const forwarded = request.headers.get("cf-connecting-ip")?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch (error) {
    return { allowed: false, reason: "unavailable", ...errorMetadata(error) };
  }
  if (!admin && process.env.NODE_ENV === "production") {
    return { allowed: false, reason: "unavailable", errorCode: "SUPABASE_ADMIN_CLIENT_UNAVAILABLE", status: 503 };
  }
  const key = createHmac("sha256", serverEnv.phoneHashSecret || serverEnv.supabaseSecretKey || localRateLimitSecret)
    .update(`${name}:${forwarded}:${identity?.trim().toLowerCase().slice(0, 254) || ""}`)
    .digest("hex");
  if (admin) {
    try {
      const { data, error } = await admin.rpc("check_rate_limit", { p_bucket_hash: key, p_max_hits: max, p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000)) });
      if (error) return { allowed: false, reason: "unavailable", ...errorMetadata(error) };
      if (typeof data !== "boolean") return { allowed: false, reason: "unavailable", errorCode: "INVALID_RATE_LIMIT_RESPONSE", status: 502 };
      return data ? { allowed: true } : { allowed: false, reason: "limited" };
    } catch (error) {
      return { allowed: false, reason: "unavailable", ...errorMetadata(error) };
    }
  }
  const now = Date.now();
  localOperations += 1;
  if (localOperations % 256 === 0) for (const [id, entry] of windows) if (entry.resetAt <= now) windows.delete(id);
  const item = windows.get(key);
  if (!item || item.resetAt <= now) {
    if (item) windows.delete(key);
    if (windows.size >= 25_000) return { allowed: false, reason: "limited" };
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }
  item.count += 1;
  return item.count <= max ? { allowed: true } : { allowed: false, reason: "limited" };
}

export async function rateLimit(request: NextRequest, name: string, max = 30, windowMs = 60_000, identity?: string) {
  return (await rateLimitDecision(request, name, max, windowMs, identity)).allowed;
}
