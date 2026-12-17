import Link from "next/link";
import { Brand } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand"><Brand /><p>Make the moments worth sharing easier to find.</p></div>
        <div className="footer-links">
          <div><span>About</span><Link href="/#top">About YouToClip</Link><Link href="/how-it-works">How it works</Link><Link href="/features">Features</Link></div>
          <div><span>Explore</span><Link href="/pricing">Pricing</Link><Link href="/faq">FAQ</Link></div>
          <div><span>Support</span><Link href="/contact">Contact details pending</Link></div>
          <div><span>Policies</span><Link href="/privacy">Privacy</Link><Link href="/cookie-policy">Cookie Policy</Link><Link href="/terms">Terms</Link><Link href="/refund-policy">Refunds</Link></div>
          <div><span>Account</span><Link href="/login">Login</Link><Link href="/signup">Get Started</Link></div>
        </div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} YouToClip</span><span>Built for the moments that matter.</span></div>
    </footer>
  );
}
