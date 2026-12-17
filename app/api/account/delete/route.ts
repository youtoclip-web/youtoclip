import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { hasR2Config, hasSupabaseServerConfig, serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteMediaObject, getR2Client } from "@/lib/storage/r2";
import { rateLimit } from "@/lib/rate-limit";
import { AbortMultipartUploadCommand } from "@aws-sdk/client-s3";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!await rateLimit(request, "account-delete", 2, 60_000)) return apiError("Too many account deletion attempts.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;

  const body = await readJson<{ confirm: string }>(request);
  if (body?.confirm !== "DELETE") return apiError("Type DELETE to confirm account deletion.");
  if (!hasR2Config() || !hasSupabaseServerConfig()) return apiError("Private storage and Supabase admin credentials must be configured before secure account deletion.", 503, "DELETION_NOT_CONFIGURED");

  const { data: uploads, error: uploadError } = await auth.supabase
    .from("uploads")
    .select("original_object_key,multipart_upload_id")
    .eq("user_id", auth.user.id);
  if (uploadError) return apiError("Could not prepare account deletion.", 503);

  const { data: objects, error: objectError } = await auth.supabase
    .from("storage_objects")
    .select("object_key")
    .eq("user_id", auth.user.id)
    .is("deleted_at", null);
  if (objectError) return apiError("Could not prepare secure media deletion.", 503);

  const adminDb = createSupabaseAdminClient();
  if (!adminDb) return apiError("Supabase admin credentials are missing.", 503);
  try {
    for (const upload of uploads || []) {
      if (upload.multipart_upload_id) {
        await getR2Client().send(new AbortMultipartUploadCommand({
          Bucket: serverEnv.r2BucketName,
          Key: upload.original_object_key,
          UploadId: upload.multipart_upload_id,
        }));
      }
    }
    for (const object of objects || []) await deleteMediaObject(object.object_key);
  } catch {
    return apiError("Some private media could not be deleted. Account deletion was stopped; contact support so cleanup can be retried.", 503, "MEDIA_DELETE_FAILED");
  }

  const { error } = await adminDb.auth.admin.deleteUser(auth.user.id);
  if (error) return apiError("Media was removed, but the account record could not be deleted. Contact support for completion.", 503, "ACCOUNT_DELETE_FAILED");
  return apiSuccess({ message: "Account and registered media deleted." });
}
