import { LegalPage } from "@/components/public-page";

export default function Page() {
  return <LegalPage title="Terms and Conditions" sections={[
    { title: "Your content", body: "Upload only videos and other material that you have the right and permission to process. You remain responsible for the people, music and other material in each upload." },
    { title: "Automated output", body: "AI-selected moments and captions can be incomplete or inaccurate and should be reviewed before sharing. The application does not promise a particular audience response or platform suitability." },
    { title: "Plans and access", body: "Plan availability and limits are shown in the product. The listed paid offers are intended as one-time purchases. The ₹199 package and the ₹49 pass duration limit remain unavailable or unconfirmed in the current product configuration." },
    { title: "Service and account actions", body: "Processing may fail or be delayed. The application includes a process to restore reserved allowance after a failed job, but final service commitments and remedy terms require operator review. Business identity, jurisdiction, liability terms, support contact, taxes and final commercial rules have not been confirmed." },
  ]} />;
}
