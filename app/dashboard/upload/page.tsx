import { UploadWizard } from "@/components/upload-wizard";
import { ConfigNotice } from "@/components/config-notice";
import { serverEnv } from "@/lib/env";
import { getServiceReadiness } from "@/lib/service-readiness";

export default async function Page() {
  const status = await getServiceReadiness();
  if (!status.processingReady) {
    return <><ConfigNotice status={status} /><div className="panel-card"><h2>Video processing is not available yet</h2><p className="field-hint">The upload form stays disabled until Supabase and private R2 access pass server checks and both the AI provider and background worker are ready. This prevents uploads from becoming jobs that cannot run.</p></div></>;
  }
  return <><ConfigNotice status={status} /><UploadWizard maxUploadBytes={serverEnv.maxUploadBytes} /></>;
}
