import "server-only";
import { apiError } from "@/lib/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/env";
import type { User } from "@supabase/supabase-js";

export async function authenticateRequest() {
  try {
    const client = await createSupabaseServerClient();
    if (!client) return { user: null, response: apiError("Supabase is not configured yet.", 503, "SUPABASE_NOT_CONFIGURED") };
    const { data, error } = await client.auth.getUser();
    if (error || !data.user?.email_confirmed_at) return { user: null, response: apiError("Sign in to continue.", 401, "AUTH_REQUIRED") };
    return { user: data.user as User, response: null, supabase: client };
  } catch {
    return { user: null, response: apiError("Sign in to continue.", 401, "AUTH_REQUIRED") };
  }
}

export async function authorizeAdmin(user: User) {
  let allowed = serverEnv.adminUserIds.has(user.id);
  if (!allowed) {
    const session = await createSupabaseServerClient();
    if (!session) return false;
    const { data, error } = await session.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
    allowed = !error && Boolean(data);
  }
  if (!allowed) return false;
  if (!serverEnv.adminRequireMfa) return true;
  const session = await createSupabaseServerClient();
  if (!session) return false;
  const { data, error } = await session.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data.currentLevel === "aal2";
}

export async function requireAdmin() {
  const auth = await authenticateRequest();
  if (!auth.user) return { user: null, response: auth.response ?? apiError("Sign in required.", 401, "AUTH_REQUIRED") };
  const allowed = await authorizeAdmin(auth.user);
  if (!allowed) return { user: null, response: apiError("Administrator access is not configured for this account.", 403, "ADMIN_REQUIRED") };
  return { user: auth.user, response: null };
}
