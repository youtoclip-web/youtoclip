import Link from "next/link";
import { ArrowDownRight, ArrowRight, AudioLines, Captions, Check, Clapperboard, Film, Upload } from "lucide-react";
import { MarketingFaq } from "@/components/marketing-faq";
import { MarketingPricing } from "@/components/marketing-pricing";

const capabilities = [
  { icon: AudioLines, title: "AI-selected highlights", text: "Find meaningful statements, engaging discussions and strong reactions from the context of a full video." },
  { icon: Captions, title: "Captions when you want them", text: "Choose synchronized subtitles for a vertical clip while keeping the source recording’s original audio." },
  { icon: Clapperboard, title: "Two output formats", text: "Create captioned vertical clips or choose the 70:30 split layout after each upload." },
  { icon: Film, title: "Original audio retained", text: "Keep the speaker’s voice and background audio from your uploaded recording. No generated narration." },
  { icon: Check, title: "Review before sharing", text: "Preview generated clips and download them during the private access window." },
];

const workflowBars = [24, 42, 31, 59, 37, 72, 48, 66, 35, 54, 76, 44, 61, 29, 50, 68, 39, 57, 73, 46];

export default function HomePage() {
  return (
    <main className="marketing-home" id="top">
      <section className="marketing-hero">
        <div className="marketing-hero-inner">
          <div className="marketing-hero-copy">
            <p className="marketing-eyebrow"><span /> AI video clipping, made clear</p>
            <h1>Your videos.<br />Your <em>best moments.</em><br />Ready to share.</h1>
            <p className="marketing-hero-lede">Turn long videos into short, engaging clips with AI-powered moment selection and captions.</p>
            <div className="marketing-actions">
              <Link className="marketing-button marketing-button-gold" href="/signup" prefetch>Start Free Trial <ArrowRight size={17} /></Link>
              <Link className="marketing-button marketing-button-outline" href="#how-it-works"><PlayIcon /> See How It Works</Link>
            </div>
            <div className="marketing-proof"><span><Check size={15} /> Upload your own video</span><span><Check size={15} /> Keep original audio</span><span><Check size={15} /> Choose your format</span></div>
          </div>

          <div className="workflow-illustration" role="img" aria-label="Illustration of a video being reviewed and prepared as short clips. This is not a product screenshot.">
            <div className="workflow-illustration-top"><span className="workflow-label">A SIMPLE WORKFLOW</span><span className="workflow-status"><i /> 3 steps</span></div>
            <div className="workflow-source"><span className="workflow-video-icon"><Film size={19} /></span><span><b>Your video</b><small>Uploaded from your device</small></span><span className="workflow-file">VIDEO</span></div>
            <div className="workflow-track" aria-hidden="true">{workflowBars.map((height, index) => <i key={index} style={{ height: (height + "%") }} />)}</div>
            <div className="workflow-selection"><span className="workflow-selection-icon"><AudioLines size={17} /></span><span><b>AI finds meaningful moments</b><small>Conversation · explanation · reaction</small></span><ArrowDownRight size={18} /></div>
            <div className="workflow-output">
              <div className="workflow-output-copy"><span className="workflow-label">THEN CHOOSE</span><b>Your output format</b><small>Keep the original audio</small></div>
              <div className="workflow-format workflow-format-active"><Captions size={16} /><span>Captions</span></div>
              <div className="workflow-format"><Clapperboard size={16} /><span>70:30</span></div>
            </div>
            <p className="workflow-disclaimer">Concept illustration · generated clips appear after processing</p>
          </div>
        </div>
        <a className="marketing-scroll" href="#how-it-works">See how it works <ArrowDownRight size={15} /></a>
      </section>

      <section className="marketing-section marketing-how" id="how-it-works">
        <div className="marketing-section-heading">
          <p className="marketing-eyebrow">HOW IT WORKS</p>
          <h2>Three steps from full video<br />to <em>shareable clips.</em></h2>
          <p>Upload a file, choose a format, then review the clips created from the moments that matter.</p>
        </div>
        <div className="marketing-steps">
          <article><span className="marketing-step-number">01</span><span className="marketing-step-icon"><Upload size={21} /></span><h3>Upload your video</h3><p>Select a video file from your device. YouTube URL input is not supported.</p></article>
          <article><span className="marketing-step-number">02</span><span className="marketing-step-icon"><AudioLines size={21} /></span><h3>AI finds the best moments</h3><p>AI-assisted analysis identifies engaging passages and shapes them into short clips.</p></article>
          <article><span className="marketing-step-number">03</span><span className="marketing-step-icon"><Film size={21} /></span><h3>Preview and download</h3><p>Review generated clips and download them while their private access window is open.</p></article>
        </div>
      </section>

      <section className="marketing-section marketing-features" id="features">
        <div className="marketing-section-heading marketing-section-heading-centered">
          <p className="marketing-eyebrow">MADE FOR THE MOMENT</p>
          <h2>Shorter edits.<br /><em>Story still intact.</em></h2>
          <p>Tools for turning long recordings into concise clips without replacing what made the original worth watching.</p>
        </div>
        <div className="marketing-feature-grid">{capabilities.map(({ icon: Icon, title, text }) => <article className="marketing-feature-card" key={title}><span className="marketing-feature-icon"><Icon size={20} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
      </section>

      <section className="marketing-pricing-section" id="pricing">
        <MarketingPricing />
      </section>

      <section className="marketing-section marketing-faq-section" id="faq">
        <MarketingFaq />
      </section>

      <section className="marketing-final-cta">
        <p className="marketing-eyebrow">YOUR NEXT VIDEO, MADE MORE SHAREABLE</p>
        <h2>Find the moments<br />people will remember.</h2>
        <p>Create an account to explore the YouToClip workflow.</p>
        <Link className="marketing-button marketing-button-gold" href="/signup" prefetch>Get Started <ArrowRight size={17} /></Link>
      </section>
    </main>
  );
}

function PlayIcon() {
  return <span className="marketing-play-icon" aria-hidden="true">▶</span>;
}