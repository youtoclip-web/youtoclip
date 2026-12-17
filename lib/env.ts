import { publicEnv } from "@/lib/public-env";
import { getIntegrationStatus } from "@/lib/integration-status";
import {
  HOSTED_SUPABASE_PROJECT_REF,
  isExactLocalSupabaseUrl,
  isServerSupabaseTargetAllowed,
} from "@/lib/supabase/target";

const clean = (value: string | undefined) => value?.trim() || undefined;
function boundedInteger(value: string | undefined, fallback: number, minimum: number, maximum: number) {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}
const localSupabaseTarget = isExactLocalSupabaseUrl(publicEnv.supabaseUrl);
const localSupabaseModeRequested = process.env.NODE_ENV === "development"
  && (process.env.ALLOW_LOCAL_SUPABASE === "true" || publicEnv.localSupabasePublicOptIn);
const localSupabaseServerTargetAllowed = isServerSupabaseTargetAllowed(publicEnv.supabaseUrl, {
  nodeEnv: process.env.NODE_ENV,
  projectRef: clean(process.env.SUPABASE_PROJECT_REF),
  serverOptIn: process.env.ALLOW_LOCAL_SUPABASE === "true",
  publicOptIn: publicEnv.localSupabasePublicOptIn,
});

export { publicEnv };

export const serverEnv = {
  supabaseProjectRef: clean(process.env.SUPABASE_PROJECT_REF),
  // A local target must never inherit or use the hosted service key.
  supabaseSecretKey: localSupabaseTarget || localSupabaseModeRequested
    ? undefined
    : clean(process.env.SUPABASE_SECRET_KEY),
  r2AccountId: clean(process.env.R2_ACCOUNT_ID),
  r2Endpoint: clean(process.env.R2_ENDPOINT),
  r2Region: clean(process.env.R2_REGION) ?? "auto",
  r2BucketName: clean(process.env.R2_BUCKET_NAME),
  r2AccessKeyId: clean(process.env.R2_ACCESS_KEY_ID),
  r2SecretAccessKey: clean(process.env.R2_SECRET_ACCESS_KEY),
  r2AllowedOrigins: (clean(process.env.R2_ALLOWED_ORIGINS) ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  openAiApiKey: clean(process.env.OPENAI_API_KEY),
  transcriptionModel: clean(process.env.OPENAI_TRANSCRIPTION_MODEL) ?? "whisper-1",
  momentModel: clean(process.env.OPENAI_MOMENT_MODEL) ?? "gpt-4o-mini",
  razorpayMode: clean(process.env.RAZORPAY_MODE) ?? "test",
  razorpayKeyId: clean(process.env.RAZORPAY_KEY_ID),
  razorpayKeySecret: clean(process.env.RAZORPAY_KEY_SECRET),
  razorpayWebhookSecret: clean(process.env.RAZORPAY_WEBHOOK_SECRET),
  productionPaymentsApproved: process.env.PRODUCTION_PAYMENTS_APPROVED === "true",
  phoneHashSecret: clean(process.env.PHONE_HASH_SECRET),
  adminUserIds: new Set((clean(process.env.ADMIN_USER_IDS) ?? "").split(",").map((id) => id.trim()).filter(Boolean)),
  adminRequireMfa: process.env.ADMIN_REQUIRE_MFA !== "false",
  maxUploadBytes: boundedInteger(clean(process.env.MAX_UPLOAD_BYTES), 5 * 1024 * 1024 * 1024, 1, 5 * 1024 * 1024 * 1024),
  downloadWindowSeconds: boundedInteger(clean(process.env.DOWNLOAD_WINDOW_SECONDS), 600, 1, 600),
  originalRetentionDays: boundedInteger(clean(process.env.ORIGINAL_RETENTION_DAYS), 0, 0, 3650) || undefined,
  pass24hMaxVideoSeconds: boundedInteger(clean(process.env.PASS_24H_MAX_VIDEO_SECONDS), 0, 0, 3600) || undefined,
  workerPollIntervalMs: boundedInteger(clean(process.env.WORKER_POLL_INTERVAL_MS), 5000, 500, 60_000),
  ffmpegPath: clean(process.env.FFMPEG_PATH),
  ffprobePath: clean(process.env.FFPROBE_PATH),
};

export function hasSupabasePublicConfig() {
  const hasPublicCredentials = Boolean(publicEnv.supabaseUrl && publicEnv.supabasePublishableKey);
  if (localSupabaseTarget) {
    return hasPublicCredentials && publicEnv.supabaseTargetMatches && localSupabaseServerTargetAllowed;
  }

  return hasPublicCredentials
    && publicEnv.supabaseTargetMatches
    && serverEnv.supabaseProjectRef === HOSTED_SUPABASE_PROJECT_REF;
}

export function hasSupabaseServerConfig() {
  // Admin/service-role operations are intentionally unavailable in local Auth mode.
  if (localSupabaseTarget) return false;
  return hasSupabasePublicConfig() && Boolean(serverEnv.supabaseSecretKey);
}

export function hasR2Config() {
  return Boolean(serverEnv.r2Endpoint === "https://96b7f632c747d9aa7d76e460d5652549.r2.cloudflarestorage.com" && serverEnv.r2AccountId === "96b7f632c747d9aa7d76e460d5652549" && serverEnv.r2BucketName === "youtoclip-media" && serverEnv.r2AccessKeyId && serverEnv.r2SecretAccessKey);
}

export function hasAiConfig() {
  return Boolean(serverEnv.openAiApiKey);
}

export function hasRazorpayTestConfig() {
  return Boolean(serverEnv.razorpayKeyId?.startsWith("rzp_test_") && serverEnv.razorpayKeySecret && serverEnv.razorpayMode === "test");
}

export function integrationStatus() {
  return getIntegrationStatus({
    supabaseAuthConfigured: hasSupabasePublicConfig(),
    supabaseServerConfigured: hasSupabaseServerConfig(),
    privateR2Configured: hasR2Config(),
    aiProviderConfigured: hasAiConfig(),
    // The worker is a separate process and currently publishes no readiness heartbeat.
    aiWorkerReady: false,
    razorpayTestCredentialsPresent: hasRazorpayTestConfig(),
    // Test credentials do not prove that hosted checkout and payment verification work.
    checkoutVerified: false,
  });
}
