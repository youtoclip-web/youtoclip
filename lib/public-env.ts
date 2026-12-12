const expectedProjectRef = "gyztghqkcrakjogptgpp";
const configuredSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || undefined;

export const publicEnv = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
  supabaseUrl: configuredSupabaseUrl,
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || undefined,
  supabaseTargetMatches: (() => { try { return new URL(configuredSupabaseUrl || "").hostname === `${expectedProjectRef}.supabase.co`; } catch { return false; } })(),
};
