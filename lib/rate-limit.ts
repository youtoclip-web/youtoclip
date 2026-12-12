import "server-only";
import { NextRequest } from "next/server";
import { createHmac } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env";

const windows = new Map<string, { count: number; resetAt: number }>();
export async function rateLimit(request: NextRequest, name: string, max = 30, windowMs = 60_000) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const admin = createSupabaseAdminClient();
  const key = createHmac("sha256", serverEnv.phoneHashSecret || serverEnv.supabaseSecretKey || "local-rate-limit").update(`${name}:${forwarded}`).digest("hex");
  if (admin) {
    const { data, error } = await admin.rpc("check_rate_limit", { p_bucket_hash: key, p_max_hits: max, p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000)) });
    return !error && data === true;
  }
  const now = Date.now(); const item = windows.get(key);
  if (!item || item.resetAt <= now) { windows.set(key, { count: 1, resetAt: now + windowMs }); return true; }
  item.count += 1;
  if (windows.size > 10_000) for (const [id, entry] of windows) if (entry.resetAt <= now) windows.delete(id);
  return item.count <= max;
}
