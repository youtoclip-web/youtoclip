import { ArrowRight } from "lucide-react";
import Link from "next/link";

const questions = [
  ["What is YouToClip?", "YouToClip helps turn user-uploaded long videos into short clips by using AI-assisted analysis to find useful or engaging moments."],
  ["How does AI select clips?", "The processing workflow transcribes and analyzes the video context to identify meaningful moments. It aims to avoid arbitrary equal-length cuts; results should be reviewed before sharing."],
  ["Can I retain the original audio?", "Yes. Generated clips retain the source video’s audio. YouToClip does not generate narration or alter the speaker’s voice."],
  ["Can I add captions?", "Yes. After uploading, choose the video-with-captions format for synchronized subtitles, or select the 70:30 layout."],
  ["What happens to uploaded videos?", "Generated clips have a ten-minute private download window after successful generation, after which cleanup is scheduled. Original-upload retention is a separate configurable policy; review the Privacy Policy for the current disclosures."],
  ["How does the free trial work?", "Confirm your email to claim the trial. One trial is allowed per submitted phone number, with three uploads total, at most one upload per day, up to five clips per video and 15 clips total. The 48-hour window starts after the first successful generation; unused uploads carry forward. Ads are shown during generation. Phone ownership is not verified, so this limit cannot prevent someone from submitting another person's number."],
  ["Do I need a subscription?", "No. The listed paid plans are one-time offers, not recurring subscriptions. Some plan details are still under review and paid checkout is not started from this page."],
];

export function MarketingFaq() {
  return (
    <div className="marketing-faq-inner">
      <div className="marketing-section-heading marketing-section-heading-centered">
        <p className="marketing-eyebrow">QUESTIONS, ANSWERED</p>
        <h2>Good to know<br /><em>before you begin.</em></h2>
        <p>Clear information about the workflow, media access and current plans.</p>
      </div>
      <div className="marketing-faq-list">{questions.map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div>
      <Link className="marketing-faq-contact" href="/contact">More questions? Contact support <ArrowRight size={15} /></Link>
    </div>
  );
}
