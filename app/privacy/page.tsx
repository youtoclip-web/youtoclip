import { LegalPage } from "@/components/public-page";

export default function Page() {
  return <LegalPage title="Privacy Policy" sections={[
    { title: "Information the application handles", body: "Depending on the features you use, the application handles account email, a submitted phone number and a one-way digest used for free-trial eligibility, plan and payment records, usage history, uploaded video, generated clips and processing-job metadata. Phone ownership is not verified. The operating business must confirm which of these data types are collected in the live configuration." },
    { title: "Media storage and access", body: "The application is designed to keep uploaded media in private object storage and uses short-lived signed URLs for generated clip previews and downloads. The code applies a ten-minute expiry to those links and schedules generated clips for cleanup. Link expiry is enforced by the application; actual object deletion depends on the cleanup worker being enabled and succeeding. Original-upload retention is not configured by default and no retention duration is promised here." },
    { title: "Providers", body: "The codebase supports Supabase for authentication and database services, Cloudflare R2 for private media storage, OpenAI for configured AI processing, and Razorpay for checkout. Which providers receive data depends on which integrations the operator enables. Confirm the actual providers, service regions, agreements and notices before launch." },
    { title: "Account actions and requests", body: "The application includes account security and deletion flows. Their availability depends on the required server services being configured and operating. The business identity, privacy contact, applicable jurisdiction, request process and any account-record retention period still require operator confirmation." },
  ]} />;
}
