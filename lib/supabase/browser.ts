"use client";

import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/public-env";

export function createSupabaseBrowserClient() {
  if (!publicEnv.supabaseUrl || !publicEnv.supabasePublishableKey || !publicEnv.supabaseTargetMatches) return null;
  return createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey);
}
