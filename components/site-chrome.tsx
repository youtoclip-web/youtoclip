"use client";
import {usePathname} from "next/navigation";import {SiteHeader} from "@/components/site-header";import {SiteFooter} from "@/components/site-footer";import {CookieConsent} from "@/components/cookie-consent";
export function SiteChrome({children}:{children:React.ReactNode}){const path=usePathname();const app=path.startsWith("/dashboard")||path.startsWith("/admin");return <>{app?children:<div className="marketing-theme"><SiteHeader isHome={path==="/"}/>{children}<SiteFooter/></div>}<CookieConsent/></>}
