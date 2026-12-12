import Link from "next/link";
import { Brand } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand"><Brand /><p>Make the moments worth sharing easier to find.</p></div>
        <div className="footer-links">
          <div><span>Explore</span><Link href="/features">Features</Link><Link href="/pricing">Pricing</Link><Link href="/how-it-works">How it works</Link></div>
          <div><span>Support</span><Link href="/faq">FAQ</Link><Link href="/contact">Contact</Link></div>
          <div><span>Policies</span><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refund-policy">Refunds</Link></div>
        </div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} YouToClip</span><span>Built for the moments that matter.</span></div>
    </footer>
  );
}
