"use client";
import {usePathname} from "next/navigation";import {SiteHeader} from "@/components/site-header";import {SiteFooter} from "@/components/site-footer";
export function SiteChrome({children}:{children:React.ReactNode}){const path=usePathname();const app=path.startsWith("/dashboard")||path.startsWith("/admin");return <>{!app&&<SiteHeader/>}{children}{!app&&<SiteFooter/>}</>}
