import Link from "next/link";
import { ArrowDownRight, ArrowRight, AudioLines, Captions, Check, Clapperboard, Clock3, Film, Play, Sparkles, Upload, WandSparkles } from "lucide-react";

const capabilities = [
  { icon: AudioLines, title: "Meaning before minutes", text: "Find useful explanations, strong reactions, and engaging exchanges instead of slicing a video into equal chunks." },
  { icon: Captions, title: "Captions that follow the words", text: "Choose synchronized subtitles while keeping the speaker’s original voice and audio intact." },
  { icon: Clapperboard, title: "Made for vertical viewing", text: "Create clean 9:16 clips, with a second 70:30 layout option for a split-screen finish." },
];

export default function HomePage() {
  return (
    <>
      <section className="hero-section">
        <div className="hero-glow hero-glow-one" /><div className="hero-glow hero-glow-two" />
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-icon"><Sparkles size={13} /></span> LONG VIDEO IN. GREAT MOMENTS OUT.</div>
            <h1>Find the moment.<br /><span>Make it a clip.</span></h1>
            <p className="hero-lede">YouToClip listens for the ideas, reactions, and stories worth sharing — then shapes them into short vertical videos.</p>
            <div className="hero-actions"><Link className="button button-primary button-large" href="/signup">Start with your video <ArrowRight size={17} /></Link><Link className="button button-outline button-large" href="/how-it-works"><Play size={15} /> See how it works</Link></div>
            <div className="hero-proof"><span><Check size={14} /> Upload your own video</span><span><Check size={14} /> Original audio preserved</span><span><Check size={14} /> No AI narration</span></div>
          </div>
          <div className="hero-visual" aria-label="Preview of the YouToClip clip creation workflow">
            <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
            <div className="workflow-card">
              <div className="workflow-top"><div><span className="tiny-overline">YOUR VIDEO</span><strong>studio-session.mp4</strong></div><span className="file-pill">MP4</span></div>
              <div className="timeline-preview"><div className="timeline-frame frame-a"><span>00:18</span></div><div className="timeline-frame frame-b"><span>04:32</span></div><div className="timeline-frame frame-c"><span>11:09</span></div><div className="timeline-frame frame-d"><span>18:46</span></div><div className="timeline-play"><Play size={14} fill="currentColor" /></div></div>
              <div className="scan-row"><span className="scan-mark"><WandSparkles size={15} /></span><div><strong>Finding the parts worth keeping</strong><span>Conversation · explanation · reaction</span></div><span className="scan-check"><Check size={14} /></span></div>
              <div className="moment-list"><div className="moment-row"><span className="moment-time">02:14</span><span className="moment-bar"><i style={{ width: "62%" }} /></span><span className="moment-score">Idea</span></div><div className="moment-row"><span className="moment-time">08:37</span><span className="moment-bar"><i style={{ width: "82%" }} /></span><span className="moment-score">Story</span></div><div className="moment-row"><span className="moment-time">16:02</span><span className="moment-bar"><i style={{ width: "70%" }} /></span><span className="moment-score">Reaction</span></div></div>
              <div className="output-preview"><div className="phone-preview"><div className="phone-screen"><span className="phone-caption">“That’s when it finally clicked.”</span><span className="phone-controls"><i /><i /><i /></span></div></div><div className="output-detail"><span className="tiny-overline">READY TO SHARE</span><strong>Vertical clip</strong><span className="duration-chip"><Clock3 size={12} /> 00:42</span></div><span className="ready-badge"><Check size={12} /> Ready</span></div>
            </div>
            <div className="floating-note note-top"><span className="note-icon note-icon-purple"><AudioLines size={16} /></span><span>Natural speech<br /><b>kept intact</b></span></div>
            <div className="floating-note note-bottom"><span className="note-icon note-icon-green"><Captions size={16} /></span><span>Captions<br /><b>in sync</b></span></div>
            <div className="visual-caption"><span className="caption-dot" /> Concept preview · generated clips appear after processing</div>
          </div>
        </div>
        <div className="hero-scroll"><span>THE EDITING WORKFLOW, SIMPLIFIED</span><ArrowDownRight size={15} /></div>
      </section>

      <section className="section process-section" id="how-it-works">
        <div className="section-heading"><div><span className="section-kicker">A CLEARER WAY TO CLIP</span><h2>From full-length to <em>feed-ready.</em></h2></div><p>Keep the story. Lose the search. YouToClip helps you move from a long recording to a set of focused, vertical moments.</p></div>
        <div className="process-steps"><article><span className="step-number">01</span><div className="step-icon"><Upload size={20} /></div><h3>Upload your video</h3><p>Bring a video file from your device. Your media stays private to your account.</p><span className="step-arrow"><ArrowRight size={17} /></span></article><article><span className="step-number">02</span><div className="step-icon"><Sparkles size={20} /></div><h3>Choose the output</h3><p>Pick synchronized captions or a clean 70:30 split-screen format for this upload.</p><span className="step-arrow"><ArrowRight size={17} /></span></article><article><span className="step-number">03</span><div className="step-icon"><Film size={20} /></div><h3>Preview and download</h3><p>Review the generated clips, then download them while the private access window is open.</p><span className="step-arrow"><ArrowRight size={17} /></span></article></div>
      </section>

      <section className="section feature-section">
        <div className="section-heading section-heading-center"><span className="section-kicker">THOUGHTFUL BY DESIGN</span><h2>Good clips keep the <em>context.</em></h2><p>Automatic doesn’t have to mean careless. The workflow is built around what makes a moment worth watching.</p></div>
        <div className="capability-grid">{capabilities.map(({ icon: Icon, title, text }, index) => <article className={`capability-card capability-${index + 1}`} key={title}><div className="capability-icon"><Icon size={19} /></div><span className="capability-index">0{index + 1}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
      </section>

      <section className="section format-section">
        <div className="format-card"><div className="format-copy"><span className="section-kicker">TWO WAYS TO FINISH</span><h2>One upload.<br /><em>Your format.</em></h2><p>Choose an output format after every upload. Your choice stays with that processing job.</p><Link href="/features" className="text-link">Explore the formats <ArrowRight size={15} /></Link></div><div className="format-options"><article className="format-option"><div className="format-phone format-phone-caption"><span className="format-play"><Play size={11} fill="currentColor" /></span><span className="format-subtitle">“Here’s the part<br />that changes everything.”</span></div><div><span className="format-tag">OPTION A</span><strong>Video with captions</strong><span>Synced subtitles · Original audio</span></div></article><article className="format-option"><div className="format-phone format-phone-split"><span className="split-main" /><span className="split-support" /></div><div><span className="format-tag">OPTION B</span><strong>70:30 video format</strong><span>Stacked split · Original audio</span></div></article></div></div>
      </section>

      <section className="final-cta"><div className="cta-sparkle"><Sparkles size={16} /></div><span className="section-kicker">YOUR STORY HAS SHORTER VERSIONS</span><h2>Start with one video.</h2><p>Upload, choose your format, and let the best moments surface.</p><Link href="/signup" className="button button-primary button-large">Create your workspace <ArrowRight size={17} /></Link><span className="cta-footnote">No YouTube URL input · Upload a video file from your device</span></section>
    </>
  );
}
