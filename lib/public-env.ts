import { isBrowserSupabaseTargetAllowed, isExactLocalSupabaseUrl } from "@/lib/supabase/target";

const configuredSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || undefined;
const localPublicOptIn = process.env.NEXT_PUBLIC_ALLOW_LOCAL_SUPABASE === "true";
const nodeEnv = process.env.NODE_ENV;

export const publicEnv = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
  supabaseUrl: configuredSupabaseUrl,
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || undefined,
  supabaseTargetMatches: isBrowserSupabaseTargetAllowed(configuredSupabaseUrl, {
    nodeEnv,
    publicOptIn: localPublicOptIn,
  }),
  isLocalSupabaseTarget: isExactLocalSupabaseUrl(configuredSupabaseUrl),
  localSupabasePublicOptIn: localPublicOptIn,
  nodeEnv,
};
