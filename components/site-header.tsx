import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/brand";

const links = [
  { href: "/how-it-works", anchor: "#how-it-works", label: "How it works" },
  { href: "/features", anchor: "#features", label: "Features" },
  { href: "/pricing", anchor: "#pricing", label: "Pricing" },
  { href: "/faq", anchor: "#faq", label: "FAQ" },
];

export function SiteHeader({ isHome = false }: { isHome?: boolean }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Brand />
        <nav className="main-nav" aria-label="Main navigation">
          {links.map((link) => <Link key={link.href} href={isHome ? link.anchor : link.href} prefetch={!isHome}>{link.label}</Link>)}
        </nav>
        <div className="header-actions">
          <Link href="/login" className="button button-quiet header-login" prefetch>Login</Link>
          <Link href="/signup" className="button button-primary header-cta" prefetch>Get Started <ArrowUpRight size={15} /></Link>
        </div>
        <details className="mobile-menu">
          <summary aria-label="Open navigation menu"><span /><span /><span /></summary>
          <nav aria-label="Mobile navigation">
            {links.map((link) => <Link key={link.href} href={isHome ? link.anchor : link.href} prefetch={!isHome}>{link.label}</Link>)}
            <Link href="/login" prefetch>Login</Link>
            <Link href="/signup" prefetch>Get Started</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
