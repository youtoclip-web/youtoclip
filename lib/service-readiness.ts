import "server-only";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getR2Client } from "@/lib/storage/r2";
import { hasR2Config, hasSupabaseServerConfig, integrationStatus, serverEnv } from "@/lib/env";
import { withServerServiceChecks, type ServerServiceChecks } from "@/lib/integration-status";

const CHECK_TIMEOUT_MS = 2_500;
const CACHE_TTL_MS = 15_000;
let cached: { expiresAt: number; checks: ServerServiceChecks } | undefined;

async function checkSupabaseServerAccess() {
  try {
    const admin = createSupabaseAdminClient();
    if (!admin) return false;
    const { error } = await admin
      .from("plan_catalog")
      .select("code")
      .limit(1)
      .abortSignal(AbortSignal.timeout(CHECK_TIMEOUT_MS));
    return !error;
  } catch {
    return false;
  }
}

async function checkPrivateR2Access() {
  try {
    await getR2Client().send(
      new HeadBucketCommand({ Bucket: serverEnv.r2BucketName }),
      { abortSignal: AbortSignal.timeout(CHECK_TIMEOUT_MS) },
    );
    return true;
  } catch {
    return false;
  }
}

export async function getServiceReadiness() {
  const configured = integrationStatus();
  if (!hasSupabaseServerConfig() || !hasR2Config()) {
    return withServerServiceChecks(configured, {
      supabaseServerAccessVerified: false,
      privateR2AccessVerified: false,
    });
  }

  if (cached && cached.expiresAt > Date.now()) {
    return withServerServiceChecks(configured, cached.checks);
  }

  const [supabaseServerAccessVerified, privateR2AccessVerified] = await Promise.all([
    checkSupabaseServerAccess(),
    checkPrivateR2Access(),
  ]);
  const checks = { supabaseServerAccessVerified, privateR2AccessVerified };
  cached = { checks, expiresAt: Date.now() + CACHE_TTL_MS };
  return withServerServiceChecks(configured, checks);
}
