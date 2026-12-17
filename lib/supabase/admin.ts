import { createClient } from "@supabase/supabase-js";
import { hasSupabaseServerConfig, publicEnv, serverEnv } from "@/lib/env";
import { isExactLocalSupabaseUrl } from "@/lib/supabase/target";

export function createSupabaseAdminClient() {
  // Do not send a hosted service key to the local Supabase endpoint.
  if (isExactLocalSupabaseUrl(publicEnv.supabaseUrl)) return null;
  if (!hasSupabaseServerConfig()) return null;
  return createClient(publicEnv.supabaseUrl!, serverEnv.supabaseSecretKey!, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}
