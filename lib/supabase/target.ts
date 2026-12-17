export const HOSTED_SUPABASE_PROJECT_REF = "gyztghqkcrakjogptgpp";
export const LOCAL_SUPABASE_PROJECT_ID = "youtoclip-local";
export const LOCAL_SUPABASE_URL = "http://127.0.0.1:54321";

type BrowserTargetOptions = {
  nodeEnv: string | undefined;
  publicOptIn: boolean;
};

type ServerTargetOptions = BrowserTargetOptions & {
  projectRef: string | undefined;
  serverOptIn: boolean;
};

export function isExactLocalSupabaseUrl(url: string | undefined) {
  return url === LOCAL_SUPABASE_URL;
}

export function matchesHostedSupabaseUrl(url: string | undefined) {
  try {
    return new URL(url || "").hostname === `${HOSTED_SUPABASE_PROJECT_REF}.supabase.co`;
  } catch {
    return false;
  }
}

export function isBrowserSupabaseTargetAllowed(
  url: string | undefined,
  options: BrowserTargetOptions,
) {
  const localModeRequested = options.nodeEnv === "development" && options.publicOptIn;
  if (localModeRequested) return isExactLocalSupabaseUrl(url);

  if (isExactLocalSupabaseUrl(url)) return false;
  if (matchesHostedSupabaseUrl(url)) return true;
  return false;
}

export function isServerSupabaseTargetAllowed(
  url: string | undefined,
  options: ServerTargetOptions,
) {
  const localModeRequested = options.nodeEnv === "development"
    && (options.serverOptIn || options.publicOptIn);
  if (localModeRequested) {
    return isExactLocalSupabaseUrl(url)
      && options.serverOptIn
      && options.publicOptIn
      && options.projectRef === LOCAL_SUPABASE_PROJECT_ID;
  }

  if (isExactLocalSupabaseUrl(url)) {
    return false;
  }

  return matchesHostedSupabaseUrl(url)
    && options.projectRef === HOSTED_SUPABASE_PROJECT_REF;
}
