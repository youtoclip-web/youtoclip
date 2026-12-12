import Link from "next/link";
import { Scissors } from "lucide-react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className={`brand${compact ? " brand-compact" : ""}`} aria-label="YouToClip home">
      <span className="brand-mark"><Scissors size={18} strokeWidth={2.4} /></span>
      {!compact && <span className="brand-word">YouTo<span>Clip</span></span>}
    </Link>
  );
}
