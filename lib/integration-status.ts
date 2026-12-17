export type IntegrationInputs = {
  supabaseAuthConfigured: boolean;
  supabaseServerConfigured: boolean;
  privateR2Configured: boolean;
  aiProviderConfigured: boolean;
  aiWorkerReady: boolean;
  razorpayTestCredentialsPresent: boolean;
  checkoutVerified: boolean;
};

export function getIntegrationStatus(input: IntegrationInputs) {
  return {
    ...input,
    uploadReady: input.supabaseServerConfigured && input.privateR2Configured,
    aiReady: input.aiProviderConfigured && input.aiWorkerReady,
    processingReady: input.supabaseServerConfigured
      && input.privateR2Configured
      && input.aiProviderConfigured
      && input.aiWorkerReady,
    paymentsReady: input.razorpayTestCredentialsPresent && input.checkoutVerified,
  };
}

export type ServerServiceChecks = {
  supabaseServerAccessVerified: boolean;
  privateR2AccessVerified: boolean;
};

export function withServerServiceChecks<T extends ReturnType<typeof getIntegrationStatus>>(
  status: T,
  checks: ServerServiceChecks,
) {
  const uploadReady = status.uploadReady && checks.supabaseServerAccessVerified && checks.privateR2AccessVerified;
  return {
    ...status,
    ...checks,
    uploadReady,
    processingReady: uploadReady && status.aiReady,
  };
}
