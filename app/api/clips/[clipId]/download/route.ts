import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess } from "@/lib/http";
import { signedPrivateDownload } from "@/lib/storage/r2";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ clipId: string }> }) {
  if (!await rateLimit(_request, "clip-download", 30, 60_000)) return apiError("Too many download requests. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;

  const { clipId } = await params;
  if (!await rateLimit(_request, "clip-download-id", 20, 60_000, clipId)) return apiError("Too many download requests. Try again shortly.", 429, "RATE_LIMITED");
  const { data, error } = await auth.supabase
    .from("generated_clips")
    .select("id,user_id,object_key,title,download_expires_at,deleted_at")
    .eq("id", clipId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (error || !data) return apiError("Clip not found.", 404, "NOT_FOUND");
  const remaining = Math.floor((Date.parse(data.download_expires_at) - Date.now()) / 1000);
  if (data.deleted_at || remaining <= 0) return apiError("The private download window has expired.", 410, "DOWNLOAD_EXPIRED");

  try {
    return apiSuccess({ url: await signedPrivateDownload(data.object_key, Math.min(remaining, 600), data.title) });
  } catch {
    return apiError("Private download link could not be created.", 503, "R2_NOT_CONFIGURED");
  }
}
