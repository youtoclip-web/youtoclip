import { publicEnv } from "@/lib/public-env";

const clean = (value: string | undefined) => value?.trim() || undefined;

export { publicEnv };

export const serverEnv = {
  supabaseProjectRef: clean(process.env.SUPABASE_PROJECT_REF),
  supabaseSecretKey: clean(process.env.SUPABASE_SECRET_KEY),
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
  maxUploadBytes: Number(clean(process.env.MAX_UPLOAD_BYTES) ?? 5 * 1024 * 1024 * 1024),
  downloadWindowSeconds: Number(clean(process.env.DOWNLOAD_WINDOW_SECONDS) ?? 600),
  originalRetentionDays: Number(clean(process.env.ORIGINAL_RETENTION_DAYS) ?? 0) || undefined,
  pass24hMaxVideoSeconds: Number(clean(process.env.PASS_24H_MAX_VIDEO_SECONDS) ?? 0) || undefined,
  workerPollIntervalMs: Number(clean(process.env.WORKER_POLL_INTERVAL_MS) ?? 5000),
  ffmpegPath: clean(process.env.FFMPEG_PATH),
  ffprobePath: clean(process.env.FFPROBE_PATH),
};

export function hasSupabasePublicConfig() {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabasePublishableKey && publicEnv.supabaseTargetMatches && serverEnv.supabaseProjectRef === "gyztghqkcrakjogptgpp");
}

export function hasSupabaseServerConfig() {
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
  return {
    supabase: hasSupabasePublicConfig() && hasSupabaseServerConfig(),
    r2: hasR2Config(),
    ai: hasAiConfig(),
    payments: hasRazorpayTestConfig(),
  };
}
