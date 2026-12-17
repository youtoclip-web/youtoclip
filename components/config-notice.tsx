import Link from "next/link";
import { AlertCircle, CheckCircle2, CircleHelp } from "lucide-react";

type Status = {
  supabaseAuthConfigured: boolean;
  supabaseServerConfigured: boolean;
  privateR2Configured: boolean;
  supabaseServerAccessVerified: boolean;
  privateR2AccessVerified: boolean;
  uploadReady: boolean;
  processingReady: boolean;
  aiProviderConfigured: boolean;
  aiWorkerReady: boolean;
  aiReady: boolean;
  razorpayTestCredentialsPresent: boolean;
  paymentsReady: boolean;
};

export function ConfigNotice({ status, title = "Connect your workspace", message = "Sign in and connect the required services to use this feature." }: { title?: string; message?: string; status?: Status }) {
  if (status) {
    const checks = [
      { name: "Supabase Auth", required: true, configured: status.supabaseAuthConfigured, label: status.supabaseAuthConfigured ? "Credentials present" : "Not configured" },
      { name: "Supabase server access", required: true, configured: status.supabaseServerAccessVerified, label: status.supabaseServerAccessVerified ? "Server check passed" : status.supabaseServerConfigured ? "Access check failed" : "Not configured" },
      { name: "R2 bucket access", required: true, configured: status.privateR2AccessVerified, label: status.privateR2AccessVerified ? "Reachable · privacy not checked" : status.privateR2Configured ? "Access check failed" : "Not configured" },
      { name: "AI processing", required: true, configured: status.aiReady, label: status.aiReady ? "Provider and worker ready" : status.aiProviderConfigured ? "Pending · worker readiness not verified" : "Not configured" },
      { name: "Razorpay test checkout", required: false, configured: status.paymentsReady, label: status.paymentsReady ? "Verified" : status.razorpayTestCredentialsPresent ? "Pending · checkout not verified" : "Setup pending" },
    ];
    return <div className="config-notice"><span className="notice-icon"><AlertCircle size={18} /></span><div><strong>Service readiness</strong><p>Credential labels reflect local server configuration. Supabase is checked with a read-only query; R2 is checked for bucket reachability. The R2 check cannot verify Cloudflare public-access or CORS settings, so confirm both before public uploads. Video uploads stay disabled until the AI provider and a running worker are verified. Payment setup remains optional and pending.</p><div className="settings-grid">{checks.map((item) => <span className={`status-pill ${item.configured ? "good" : "warning"}`} key={item.name} title={item.required ? "Required for video processing" : "Optional or not yet enabled"}>{item.configured ? <CheckCircle2 size={12} /> : <CircleHelp size={12} />} {item.required ? "Required" : "Optional"} · {item.name} · {item.label}</span>)}</div><p>Video processing: {status.processingReady ? "Supabase, private R2, AI provider and worker checks passed; upload initialization rechecks access." : status.uploadReady ? "storage checks passed, but video uploads are unavailable until AI provider and worker readiness are verified" : "unavailable until Supabase and private R2 server-access checks pass"}.</p><Link href="/dashboard/settings">View setup requirements <span>→</span></Link></div></div>;
  }
  return <div className="config-notice"><span className="notice-icon"><AlertCircle size={18} /></span><div><strong>{title}</strong><p>{message}</p><Link href="/signup">Create an account <span>→</span></Link></div></div>;
}

export function ReadyNotice({ children }: { children: React.ReactNode }) {
  return <div className="ready-notice"><CheckCircle2 size={17} /><span>{children}</span></div>;
}
