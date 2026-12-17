import { DeleteAccountForm, LogoutButton } from "@/components/account-actions";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [user, supabase] = await Promise.all([getCurrentUser(), createSupabaseServerClient()]);
  const { data: profile } = user && supabase
    ? await supabase.from("profiles").select("display_name,phone_verified_at,created_at").eq("user_id", user.id).maybeSingle()
    : { data: null };
  const metadataPhone = typeof user?.app_metadata?.trial_phone_e164 === "string"
    ? user.app_metadata.trial_phone_e164
    : typeof user?.user_metadata?.phone_e164 === "string"
      ? user.user_metadata.phone_e164
      : typeof user?.user_metadata?.pending_phone === "string"
        ? user.user_metadata.pending_phone
        : null;
  const phone = metadataPhone || user?.phone || null;

  return <>
    <div className="dash-heading">
      <div>
        <span className="page-eyebrow">ACCOUNT & SECURITY</span>
        <h1>Account settings</h1>
        <p>Manage sign-in, verification and personal account actions.</p>
      </div>
      <LogoutButton />
    </div>
    <div className="settings-grid">
      <article className="settings-item"><strong>Email</strong><span>{user?.email || "Not available"}</span></article>
      <article className="settings-item">
        <strong>Trial phone number</strong>
        <span>{phone || "Not provided"} · {profile?.phone_verified_at ? "Phone verified" : "Not phone-verified; used only for trial eligibility"}</span>
      </article>
      <article className="settings-item">
        <strong>Account created</strong>
        <span>{profile?.created_at ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(profile.created_at)) : "—"}</span>
      </article>
      <article className="settings-item">
        <strong>Security</strong>
        <span>Supabase Auth sessions are stored in secure, HTTP-only cookies.</span>
        <Link href="/forgot-password">Reset password</Link>
      </article>
    </div>
    <div style={{ marginTop: 18 }}><DeleteAccountForm /></div>
  </>;
}
