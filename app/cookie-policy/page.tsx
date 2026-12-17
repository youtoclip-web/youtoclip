import { LegalPage } from "@/components/public-page";

export default function Page() {
  return <LegalPage title="Cookie Policy" sections={[
    { title: "Essential session cookies", body: "The application uses Supabase-managed session cookies so sign-in, session refresh, account security and protected pages can work. Essential cookies remain enabled when you reject optional cookies. Their exact names and lifetimes depend on the Supabase project settings and must be confirmed before launch." },
    { title: "Optional cookies and browser storage", body: "Your choice about optional cookies is saved in this browser’s local storage. The current application does not load analytics. The code can load a configured advertising provider only when advertising is enabled and you have allowed optional cookies; no such provider is assumed to be active." },
    { title: "Changing your choice", body: "Use the Cookie settings control available on every page to accept or reject optional cookies again. Your choice does not disable essential authentication or security cookies." },
    { title: "Details to confirm", body: "Before public launch, confirm the Supabase cookie configuration, any optional provider actually enabled, the provider’s cookie behavior, applicable consent requirements and the policy’s effective date." },
  ]} />;
}
