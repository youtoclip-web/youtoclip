import type { Metadata } from "next";
import "./globals.css";
import "./extra.css";
import "./marketing.css";
import "./brand-ui.css";
import { SiteChrome } from "@/components/site-chrome";

export const metadata: Metadata = {
  title: { default: "YouToClip — Your best moments, ready to share", template: "%s · YouToClip" },
  description: "Turn long videos into clear, vertical short clips with AI-assisted moment selection.",
  applicationName: "YouToClip",
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
