import Link from "next/link";
import { Activity, CreditCard, Film, FolderOpen, Gauge, Settings, Shield, Upload, UserRound } from "lucide-react";
import { Brand } from "@/components/brand";

const workspaceLinks = [
  { href: "/dashboard", label: "Overview", icon: Gauge },
  { href: "/dashboard/upload", label: "New video", icon: Upload },
  { href: "/dashboard/projects", label: "My clips", icon: Film },
  { href: "/dashboard/usage", label: "Plan & usage", icon: Activity },
  { href: "/dashboard/payments", label: "Payments", icon: CreditCard },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-frame">
      <aside className="app-sidebar">
        <Brand />
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Workspace">
          {workspaceLinks.map(({ href, label, icon: Icon }) => <Link href={href} key={href}><Icon size={17} /><span>{label}</span></Link>)}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-card"><span className="sidebar-card-icon"><FolderOpen size={17} /></span><strong>Your next clip starts here</strong><span>Upload a video to find its strongest moments.</span><Link href="/dashboard/upload">Upload a video <span>→</span></Link></div>
        <nav className="sidebar-nav sidebar-bottom" aria-label="Account">
          <Link href="/dashboard/account"><UserRound size={17} /><span>Account</span></Link>
          <Link href="/dashboard/security"><Shield size={17} /><span>Security</span></Link>
          <Link href="/dashboard/settings"><Settings size={17} /><span>Settings</span></Link>
          <Link href="/admin"><Shield size={17} /><span>Admin</span></Link>
        </nav>
      </aside>
      <section className="app-main">
        <header className="app-topbar"><div className="crumb">YouToClip <span>/</span> Workspace</div><div className="topbar-right"><span className="live-dot" /> Private workspace <Link href="/dashboard/account" aria-label="Account settings"><UserRound size={17} /></Link></div></header>
        <div className="app-content">{children}</div>
      </section>
    </div>
  );
}
