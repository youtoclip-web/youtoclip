import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { hasSupabaseServerConfig } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { completeMultipartUpload, headMediaObject } from "@/lib/storage/r2";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  if (!await rateLimit(request, "upload-complete", 10, 60_000)) return apiError("Too many upload requests. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;
  if (!hasSupabaseServerConfig()) return apiError("Supabase server credentials are not configured.", 503);

  const { jobId } = await params;
  if (!await rateLimit(request, "upload-complete-job", 5, 60_000, jobId)) return apiError("Too many upload requests. Try again shortly.", 429, "RATE_LIMITED");
  const body = await readJson<{ parts: Array<{ partNumber: number; etag: string }> }>(request, 1024 * 1024);
  if (!Array.isArray(body?.parts) || body.parts.length < 1 || body.parts.length > 10000 || body.parts.some((part) => !Number.isInteger(part.partNumber) || part.partNumber < 1 || typeof part.etag !== "string" || part.etag.length > 200)) {
    return apiError("Invalid multipart completion list.");
  }

  const { data, error } = await auth.supabase
    .from("processing_jobs")
    .select("id,user_id,status,upload_id,uploads(size_bytes,original_object_key,multipart_upload_id)")
    .eq("id", jobId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error || !data) return apiError("Upload job not found.", 404, "NOT_FOUND");
  if (["queued", "preparing", "transcribing", "selecting_moments", "rendering", "finalizing", "ready"].includes(data.status)) {
    return apiSuccess({ jobId, status: data.status });
  }
  if (data.status !== "uploading") return apiError("This upload cannot be completed.", 409, "UPLOAD_CLOSED");

  const upload = Array.isArray(data.uploads) ? data.uploads[0] : data.uploads;
  if (!upload?.multipart_upload_id || !upload.original_object_key) return apiError("Upload is not initialized.", 409);
  const ordered = [...body.parts].sort((a, b) => a.partNumber - b.partNumber);
  if (ordered.some((part, index) => part.partNumber !== index + 1)) return apiError("Upload parts are incomplete or duplicated.");

  const adminDb = createSupabaseAdminClient();
  if (!adminDb) return apiError("Supabase server credentials are not configured.", 503);
  let multipartFinalized = false;
  try {
    await completeMultipartUpload(upload.original_object_key, upload.multipart_upload_id, ordered.map(({ partNumber, etag }) => ({ partNumber, etag })));
    multipartFinalized = true;
    const head = await headMediaObject(upload.original_object_key);
    if (Number(head.ContentLength) !== Number(upload.size_bytes)) throw new Error("Uploaded size did not match the reserved size.");

    const { error: uploadUpdateError } = await adminDb
      .from("uploads")
      .update({ multipart_upload_id: null, upload_status: "processing" })
      .eq("id", data.upload_id)
      .eq("user_id", auth.user.id);
    if (uploadUpdateError) throw uploadUpdateError;

    const { error: jobUpdateError } = await adminDb
      .from("processing_jobs")
      .update({ status: "queued", stage: "Preparing video", progress: 4, updated_at: new Date().toISOString() })
      .eq("id", jobId)
      .eq("user_id", auth.user.id);
    if (jobUpdateError) throw jobUpdateError;

    return apiSuccess({ jobId, status: "queued", stage: "Preparing video" });
  } catch {
    const { error: restoreError } = await adminDb.rpc("worker_fail_job", {
      p_job_id: jobId,
      p_code: "UPLOAD_FINALIZE_FAILED",
      p_message: "The uploaded media could not be finalized safely.",
    });
    if (restoreError) {
      return apiError("Upload finalization failed, and the database could not confirm job failure or allowance restoration. Do not retry until support reconciles the upload.", 503, "UPLOAD_FINALIZE_RECONCILIATION_REQUIRED");
    }
    if (multipartFinalized) {
      return apiError("The private upload finished, but it could not be queued. The job was marked failed and its reserved allowance was restored. Contact support before retrying.", 503, "UPLOAD_FINALIZE_FAILED");
    }
    return apiError("Upload finalization failed. Reserved usage has been restored.", 400, "UPLOAD_FINALIZE_FAILED");
  }
}
