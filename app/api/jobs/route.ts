import { NextRequest } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { apiError, apiSuccess } from "@/lib/http";
import { hasSupabaseServerConfig } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const activeStatuses = ["uploading", "queued", "preparing", "transcribing", "selecting_moments", "rendering", "finalizing"];
type AdminDb = NonNullable<ReturnType<typeof createSupabaseAdminClient>>;
type UserDb = NonNullable<Awaited<ReturnType<typeof import("@/lib/supabase/server").createSupabaseServerClient>>>;
function omitEntitlementId<T extends { entitlement_id: string }>(job: T) {
  const { entitlement_id, ...visible } = job;
  void entitlement_id;
  return visible;
}

async function getTrialAds(userDb: UserDb, adminDb: AdminDb, activeJobs: Array<{ id: string; entitlement_id: string }>) {
  if (!activeJobs.length) return null;
  const ids = [...new Set(activeJobs.map((job) => job.entitlement_id))];
  const { data: entitlements } = await userDb.from("entitlements").select("id,plan_code").in("id", ids);
  const trialIds = new Set((entitlements || []).filter((entitlement) => entitlement.plan_code === "free_trial").map((entitlement) => entitlement.id));
  const jobIds = activeJobs.filter((job) => trialIds.has(job.entitlement_id)).map((job) => job.id);
  if (!jobIds.length) return null;

  const { data } = await adminDb.from("ad_config").select("enabled,provider,publisher_id,slot_ids").eq("id", true).maybeSingle();
  if (!data) return { enabled: false, provider: null, publisherId: null, slotIds: {}, jobIds };
  return {
    enabled: Boolean(data.enabled),
    provider: data.provider as string | null,
    publisherId: data.publisher_id as string | null,
    slotIds: (data.slot_ids || {}) as Record<string, string>,
    jobIds,
  };
}

export async function GET(request: NextRequest) {
  if (!await rateLimit(request, "job-reads", 60, 60_000)) return apiError("Too many workspace requests. Try again shortly.", 429, "RATE_LIMITED");
  const auth = await authenticateRequest();
  if (!auth.user) return auth.response;
  if (!hasSupabaseServerConfig()) return apiError("Supabase server credentials are not configured.", 503);
  const userDb = auth.supabase;
  const adminDb = createSupabaseAdminClient();
  if (!adminDb) return apiError("Supabase is not configured.", 503);

  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const { data, error } = await userDb.from("processing_jobs").select("id,status,stage,progress,error_code,created_at,finished_at,output_format,requested_clip_count,entitlement_id,uploads(original_name),generated_clips(id,title,duration_seconds,start_seconds,end_seconds,download_expires_at,deleted_at)").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
    if (error || !data) return apiError("Job not found.", 404, "NOT_FOUND");
    const trialAds = activeStatuses.includes(data.status) ? await getTrialAds(userDb, adminDb, [data]) : null;
    return apiSuccess({ job: omitEntitlementId(data), trialAds, serverNow: new Date().toISOString() });
  }

  const { data, error } = await userDb.from("processing_jobs").select("id,status,stage,progress,error_code,created_at,finished_at,output_format,requested_clip_count,entitlement_id,uploads(original_name),generated_clips(id,title,duration_seconds,download_expires_at,deleted_at)").eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(50);
  if (error) return apiError("Could not load processing jobs.", 503, "DATABASE_ERROR");
  const jobs = data || [];
  const activeJobs = jobs.filter((job) => activeStatuses.includes(job.status));
  const trialAds = await getTrialAds(userDb, adminDb, activeJobs);
  return apiSuccess({ jobs: jobs.map(omitEntitlementId), trialAds, serverNow: new Date().toISOString() });
}
