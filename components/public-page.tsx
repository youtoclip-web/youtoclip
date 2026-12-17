import Link from "next/link";
import type { ReactNode } from "react";

export function PublicPage({ kicker, title, lede, children }: { kicker: string; title: string; lede: string; children?: ReactNode }) {
  return <main className="page-wrap"><span className="page-eyebrow">{kicker.toUpperCase()}</span><h1 className="page-title">{title}</h1><p className="page-lede">{lede}</p>{children}</main>;
}

export function ContentCards({ items }: { items: Array<{ title: string; text: string }> }) {
  return <div className="content-grid">{items.map((item) => <article className="content-card" key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>;
}

export function LegalPage({ title, updated = "Draft — effective date pending confirmation", sections }: { title: string; updated?: string; sections: Array<{ title: string; body: string }> }) {
  return <PublicPage kicker="YouToClip policies" title={title} lede={`${updated}. This draft describes current application behavior where known. Confirm the operating business, jurisdiction, contact details, provider use and final policy language before public launch.`}><div className="legal-card">{sections.map((section) => <section key={section.title}><h2>{section.title}</h2><p>{section.body}</p></section>)}<p>For support, use the contact page. Do not upload video unless you have the rights and consent needed to process it.</p><Link className="text-link" href="/contact">Contact support</Link></div></PublicPage>;
}
