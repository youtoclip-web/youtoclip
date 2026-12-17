import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { serverEnv } from "@/lib/env";
import { getServiceReadiness } from "@/lib/service-readiness";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { abortMultipartUpload, createMultipartUpload, newObjectKey } from "@/lib/storage/r2";
import { sanitizeFileName } from "@/lib/security";
import { rateLimit } from "@/lib/rate-limit";
import type { OutputFormat } from "@/lib/domain/plans";
export const runtime="nodejs";
const types=new Set(["video/mp4","video/quicktime","video/webm","video/x-matroska","video/x-msvideo","video/mpeg","video/ogg"]);
export async function POST(request:NextRequest){
 if(!await rateLimit(request,"upload-init",10,60_000))return apiError("Too many upload requests.",429,"RATE_LIMITED");
 const auth=await authenticateRequest();if(!auth.user)return auth.response;
 const readiness=await getServiceReadiness();
 if(!readiness.uploadReady)return apiError("Supabase server access and private R2 access must pass before uploads can start.",503,"STORAGE_NOT_READY");
 if(!readiness.aiReady)return apiError("Video processing is not available until the AI provider and background worker are ready.",503,"PROCESSING_NOT_READY");
 const b=await readJson<{name:string;type:string;size:number;duration:number;format:OutputFormat;clipCount:number;idempotencyKey:string}>(request);
 if(!b||!b.name||!types.has(b.type)||!Number.isInteger(b.size)||b.size<1||b.size>serverEnv.maxUploadBytes||!Number.isFinite(b.duration)||b.duration<=0||!(["captions","split_70_30"] as unknown[]).includes(b.format)||!Number.isInteger(b.clipCount)||b.clipCount<1||b.clipCount>15||!b.idempotencyKey||b.idempotencyKey.length>100)return apiError("Video file or processing options are invalid. Supported video formats are MP4, MOV, WebM, MKV, AVI, MPEG and Ogg.");
 const userClient=await createSupabaseServerClient();const admin=createSupabaseAdminClient();if(!userClient||!admin)return apiError("Supabase server credentials are missing.",503,"SUPABASE_NOT_CONFIGURED");
 const uploadId=randomUUID();const key=newObjectKey(auth.user.id,"originals");
 const {data:jobId,error}=await userClient.rpc("reserve_video_job",{p_upload_id:uploadId,p_object_key:key,p_name:sanitizeFileName(b.name),p_type:b.type,p_size:b.size,p_duration:b.duration,p_format:b.format,p_clip_count:b.clipCount,p_idempotency_key:b.idempotencyKey});
  if(error||!jobId)return apiError("Plan allowance could not be reserved. Check the active plan and its limits.",409,"ENTITLEMENT_REJECTED");
 const {data:reservedUpload,error:reservationLookupError}=await userClient.from("uploads").select("id").eq("id",uploadId).eq("user_id",auth.user.id).maybeSingle();
 if(reservationLookupError)return apiError("Could not verify the upload reservation. Check your workspace before retrying.",503,"UPLOAD_RESERVATION_UNVERIFIED");
 if(!reservedUpload)return apiError("This upload request was already accepted. Check your workspace before starting another upload.",409,"IDEMPOTENCY_KEY_REUSED");
 let multipartId: string | undefined;
 try { multipartId=await createMultipartUpload(key,b.type); const {error:updateError}=await admin.from("uploads").update({multipart_upload_id:multipartId,upload_status:"uploading"}).eq("id",uploadId).eq("user_id",auth.user.id); if(updateError)throw updateError;
   if(serverEnv.originalRetentionDays){const deleteAfter=new Date(Date.now()+serverEnv.originalRetentionDays*86400_000).toISOString();const {error:retentionError}=await admin.from("storage_objects").update({retention_until:deleteAfter}).eq("object_key",key);if(retentionError)throw retentionError;const {error:queueError}=await admin.from("cleanup_queue").insert({object_key:key,user_id:auth.user.id,delete_after:deleteAfter});if(queueError)throw queueError;}
   return apiSuccess({jobId,uploadId,partSize:16*1024*1024});
 } catch { if(multipartId)try{await abortMultipartUpload(key,multipartId);}catch{} await admin.rpc("worker_fail_job",{p_job_id:jobId,p_code:"STORAGE_INIT_FAILED",p_message:"Private storage could not initialize this upload."}); return apiError("Private storage could not initialize this upload. Reserved usage has been restored.",503,"STORAGE_INIT_FAILED"); }
}
