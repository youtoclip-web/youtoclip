import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { signUploadPart } from "@/lib/storage/r2";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  if (!await rateLimit(request, "upload-parts", 60, 60_000)) return apiError("Too many upload requests. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;

  const { jobId } = await params;
  if (!await rateLimit(request, "upload-parts-job", 40, 60_000, jobId)) return apiError("Too many upload requests. Try again shortly.", 429, "RATE_LIMITED");
  const body = await readJson<{ partNumbers: number[] }>(request, 64 * 1024);
  if (!Array.isArray(body?.partNumbers) || body.partNumbers.length < 1 || body.partNumbers.length > 10 || body.partNumbers.some((n) => !Number.isInteger(n) || n < 1 || n > 10000)) {
    return apiError("Invalid upload part list.");
  }

  const { data, error } = await auth.supabase
    .from("processing_jobs")
    .select("id,user_id,status,upload_id,uploads(size_bytes,original_object_key,multipart_upload_id)")
    .eq("id", jobId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error || !data) return apiError("Upload job not found.", 404, "NOT_FOUND");
  if (data.status !== "uploading") return apiError("This upload is no longer accepting parts.", 409, "UPLOAD_CLOSED");

  const upload = Array.isArray(data.uploads) ? data.uploads[0] : data.uploads;
  if (!upload?.multipart_upload_id || !upload.original_object_key) return apiError("Upload is not initialized.", 409, "UPLOAD_NOT_INITIALIZED");
  const partCount = Math.ceil(Number(upload.size_bytes) / (16 * 1024 * 1024));
  if (body.partNumbers.some((n) => n > partCount)) return apiError("Part number exceeds the expected upload size.");

  try {
    const parts = await Promise.all(body.partNumbers.map(async (partNumber) => ({
      partNumber,
      url: await signUploadPart(upload.original_object_key!, upload.multipart_upload_id!, partNumber),
    })));
    return apiSuccess({ parts, expiresInSeconds: 900 });
  } catch {
    return apiError("Could not authorize upload parts. Check private R2 configuration.", 503, "R2_SIGNING_FAILED");
  }
}
