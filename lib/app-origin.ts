type AppOriginOptions = {
  configuredAppUrl?: string;
  vercelUrl?: string;
  vercelEnvironment?: string;
  isVercel?: boolean;
  production: boolean;
};

function normalizedOrigin(value: string | undefined, requireHttps: boolean) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.username || url.password || (url.protocol !== "https:" && url.protocol !== "http:")) return undefined;
    if (requireHttps && url.protocol !== "https:") return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

export function vercelDeploymentOrigin(value: string | undefined) {
  if (!value || /[/?#@]/.test(value)) return undefined;
  const origin = normalizedOrigin(value.startsWith("https://") ? value : `https://${value}`, true);
  if (!origin) return undefined;
  try {
    return new URL(origin).hostname.toLowerCase().endsWith(".vercel.app") ? origin : undefined;
  } catch {
    return undefined;
  }
}

export function resolveAppBaseUrl(options: AppOriginOptions) {
  const deploymentOrigin = options.isVercel ? vercelDeploymentOrigin(options.vercelUrl) : undefined;
  if (options.vercelEnvironment === "preview" && deploymentOrigin) return deploymentOrigin;

  const configuredOrigin = normalizedOrigin(options.configuredAppUrl, options.production);
  if (configuredOrigin) return configuredOrigin;
  if (deploymentOrigin) return deploymentOrigin;
  return options.production ? undefined : "http://localhost:3000";
}

export function getAppBaseUrl() {
  return resolveAppBaseUrl({
    configuredAppUrl: process.env.NEXT_PUBLIC_APP_URL,
    vercelUrl: process.env.VERCEL_URL,
    vercelEnvironment: process.env.VERCEL_ENV,
    isVercel: process.env.VERCEL === "1",
    production: process.env.NODE_ENV === "production",
  });
}

export function isAllowedApiOrigin(origin: string | null, options: Omit<AppOriginOptions, "vercelEnvironment" | "isVercel">) {
  const requestOrigin = normalizedOrigin(origin ?? undefined, options.production);
  if (!requestOrigin) return false;

  const configuredOrigin = normalizedOrigin(options.configuredAppUrl, options.production);
  const deploymentOrigin = vercelDeploymentOrigin(options.vercelUrl);
  return requestOrigin === configuredOrigin || requestOrigin === deploymentOrigin;
}
