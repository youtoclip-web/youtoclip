import {redirect} from "next/navigation";import {getCurrentUser} from "@/lib/supabase/server";import {AppShell} from "@/components/app-shell";
export const metadata={robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}){const user=await getCurrentUser();if(!user)redirect("/login");return <AppShell>{children}</AppShell>}
