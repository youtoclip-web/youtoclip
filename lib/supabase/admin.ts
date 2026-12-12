import { createClient } from "@supabase/supabase-js";
import { hasSupabaseServerConfig, publicEnv, serverEnv } from "@/lib/env";

export function createSupabaseAdminClient() {
  if (!hasSupabaseServerConfig()) return null;
  return createClient(publicEnv.supabaseUrl!, serverEnv.supabaseSecretKey!, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}
