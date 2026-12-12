import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";

export function ConfigNotice({ status, title = "Connect your workspace", message = "Sign in and connect the required services to use this feature." }: { title?: string; message?: string; status?: { supabase: boolean; r2: boolean; ai: boolean; payments: boolean } }) {
  if (status) return <div className="config-notice"><span className="notice-icon"><AlertCircle size={18} /></span><div><strong>Service configuration</strong><p>These indicators check for local configuration only. They do not claim remote access is verified.</p><div className="settings-grid">{Object.entries({Supabase:status.supabase,"Private R2":status.r2,"AI processing":status.ai,"Razorpay test":status.payments}).map(([name,configured])=><span className={`status-pill ${configured?"good":"warning"}`} key={name}>{configured?<CheckCircle2 size={12}/>:<AlertCircle size={12}/>} {name} · {configured?"Configured":"Missing"}</span>)}</div><Link href="/dashboard/settings">View setup requirements <span>→</span></Link></div></div>;
  return <div className="config-notice"><span className="notice-icon"><AlertCircle size={18} /></span><div><strong>{title}</strong><p>{message}</p><Link href="/signup">Create an account <span>→</span></Link></div></div>;
}

export function ReadyNotice({ children }: { children: React.ReactNode }) {
  return <div className="ready-notice"><CheckCircle2 size={17} /><span>{children}</span></div>;
}
