import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess } from "@/lib/http";
import { hasR2Config, hasSupabaseServerConfig } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { abortMultipartUpload, deleteMediaObject } from "@/lib/storage/r2";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  if (!await rateLimit(request, "upload-abort", 10, 60_000)) return apiError("Too many upload requests. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;
  if (!hasR2Config() || !hasSupabaseServerConfig()) return apiError("Storage and database credentials are required to abort safely.", 503);

  const { jobId } = await params;
  if (!await rateLimit(request, "upload-abort-job", 5, 60_000, jobId)) return apiError("Too many upload requests. Try again shortly.", 429, "RATE_LIMITED");
  const { data, error } = await auth.supabase
    .from("processing_jobs")
    .select("id,user_id,status,upload_id,uploads(original_object_key,multipart_upload_id)")
    .eq("id", jobId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error || !data) return apiError("Upload job not found.", 404);

  if (["ready", "failed", "cancelled"].includes(data.status)) return apiSuccess({ status: data.status });
  const upload = Array.isArray(data.uploads) ? data.uploads[0] : data.uploads;
  try {
    if (upload?.multipart_upload_id) await abortMultipartUpload(upload.original_object_key, upload.multipart_upload_id);
    if (upload?.original_object_key) await deleteMediaObject(upload.original_object_key);
  } catch {
    return apiError("R2 did not confirm upload cleanup. The job remains reserved until cleanup succeeds.", 503, "UPLOAD_CLEANUP_FAILED");
  }

  const adminDb = createSupabaseAdminClient();
  if (!adminDb) return apiError("Supabase is not configured.", 503);
  const { error: failError } = await adminDb.rpc("worker_fail_job", {
    p_job_id: jobId,
    p_code: "UPLOAD_ABORTED",
    p_message: "The upload was cancelled before processing.",
  });
  if (failError) return apiError("Upload files were removed, but reservation cleanup failed.", 503, "USAGE_RESTORE_FAILED");
  return apiSuccess({ status: "failed", message: "Upload cancelled and allowance restored." });
}
