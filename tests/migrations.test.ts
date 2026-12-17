import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migrationDirectory = new URL("../supabase/migrations/", import.meta.url);
const foundation = readFileSync(new URL("../supabase/migrations/202612120001_foundation.sql", import.meta.url), "utf8");
const emailTrial = readFileSync(new URL("../supabase/migrations/202612150001_email_only_trial_phone.sql", import.meta.url), "utf8");
const claimFunction = emailTrial.match(/CREATE OR REPLACE FUNCTION public\.confirm_phone_and_claim_trial[\s\S]*?\$\$;/i)?.[0] || "";
const reserveFunction = emailTrial.match(/CREATE OR REPLACE FUNCTION public\.reserve_video_job[\s\S]*?\$\$;/i)?.[0] || "";

describe("Supabase migration safety", () => {
  it("keeps migrations in timestamp order", () => {
    const names = readdirSync(migrationDirectory).filter((name) => name.endsWith(".sql")).sort();
    expect(names).toEqual([
      "202612120001_foundation.sql",
      "202612120002_operations.sql",
      "202612120003_cleanup_claims.sql",
      "202612120004_storage_registry.sql",
      "202612120005_admin_audit.sql",
      "202612150001_email_only_trial_phone.sql",
    ]);
  });

  it("contains no direct destructive table operations", () => {
    const names = readdirSync(migrationDirectory).filter((name) => name.endsWith(".sql"));
    const sql = names.map((name) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8")).join("\n");
    expect(sql).not.toMatch(/\b(drop\s+(?:table|schema|index|type|function|policy|trigger)|truncate\s+table|delete\s+from)\b/i);
  });

  it("enforces one free-trial entitlement per user with a partial unique index", () => {
    expect(foundation).toMatch(/create unique index entitlements_one_free_trial_per_user_idx\s+on public\.entitlements\s*\(user_id\)\s+where plan_code\s*=\s*'free_trial'/i);
  });

  it("requires email-confirmed service-side trial claims without marking phones verified", () => {
    expect(claimFunction).toMatch(/auth\.role\(\)\s*<>\s*'service_role'/i);
    expect(claimFunction).toMatch(/auth\.users\s+where id\s*=\s*uid and email_confirmed_at is not null/i);
    expect(claimFunction).toMatch(/p_phone_digest is null or p_phone_digest !~ '\^\[0-9a-f\]\{64\}\$'/i);
    expect(claimFunction).toMatch(/SELECT id INTO result_id[\s\S]*?IF result_id IS NOT NULL AND current_digest IS DISTINCT FROM p_phone_digest THEN/i);
    expect(claimFunction).toMatch(/IF result_id IS NOT NULL THEN\s+RETURN result_id;\s+END IF;[\s\S]*?INSERT INTO public\.entitlements/i);
    expect(claimFunction).toMatch(/SELECT phone_digest INTO current_digest[\s\S]*?FROM public\.profiles[\s\S]*?WHERE user_id = uid[\s\S]*?FOR UPDATE/i);
    expect(claimFunction).toMatch(/INSERT INTO public\.entitlements\(user_id, plan_code, status\)[\s\S]*?RETURNING id INTO result_id/i);
    expect(claimFunction).not.toMatch(/phone_verified_at\s*=|phone_confirmed_at\s*=/i);
    expect(claimFunction).not.toMatch(/update public\.entitlements/i);
  });

  it("hard-caps free-trial clip reservations at five and preserves allowance restoration on failure", () => {
    expect(reserveFunction).toMatch(/IF e\.plan_code = 'free_trial' THEN[\s\S]*?max_clips := least\(max_clips, 5\)/i);
    expect(reserveFunction).toMatch(/e\.uploads_used >= 3/);
    expect(reserveFunction).toMatch(/e\.clips_used \+ p_clip_count > 15/);
    expect(reserveFunction).toMatch(/one trial upload per Kolkata day/);
    expect(reserveFunction).toMatch(/first_used_at \+ interval '48 hours'/);

    const failFunction = foundation.match(/create or replace function public\.worker_fail_job[\s\S]*?\$\$;/i)?.[0] || "";
    expect(reserveFunction).toMatch(/uploads_used = uploads_used \+ 1, clips_used = clips_used \+ p_clip_count/i);
    expect(failFunction).toMatch(/uploads_used=greatest\(0,uploads_used-1\),clips_used=greatest\(0,clips_used-j\.requested_clip_count\)/i);
    expect(failFunction).toMatch(/restore:'\|\|j\.id::text/);
  });

  it("does not change permissions, RLS policies, or triggers", () => {
    expect(emailTrial).not.toMatch(/\b(?:GRANT|REVOKE)\b|\bALTER\s+TABLE\b|\b(?:CREATE|DROP)\s+POLICY\b|\bDROP\s+TRIGGER\b/i);
  });
});
