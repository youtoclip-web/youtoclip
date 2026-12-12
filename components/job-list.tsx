"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Download, Film, RefreshCw } from "lucide-react";
import { TrialAd } from "@/components/trial-ad";

type Clip = { id: string; title: string; duration_seconds: number; download_expires_at: string; deleted_at: string | null };
type Job = {
  id: string; status: string; stage: string; progress: number; created_at: string;
  output_format: string; requested_clip_count: number;
  uploads?: { original_name: string } | Array<{ original_name: string }> | null;
  generated_clips?: Clip[];
};
type TrialAds = { enabled: boolean; provider: string | null; publisherId: string | null; slotIds: Record<string, string>; jobIds: string[] } | null;

const formatKolkata = (date: string) => new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
}).format(new Date(date));

export function JobList() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [serverNow, setServerNow] = useState<number | null>(null);
  const [trialAds, setTrialAds] = useState<TrialAds>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/jobs", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "Could not load jobs.");
        if (active) {
          setJobs(data.jobs || []);
          setTrialAds(data.trialAds || null);
          setServerNow(Date.parse(data.serverNow));
          setError("");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load jobs.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const poll = setInterval(() => void load(), 5000);
    const countdown = setInterval(() => setServerNow((now) => now === null ? null : now + 1000), 1000);
    return () => { active = false; clearInterval(poll); clearInterval(countdown); };
  }, []);

  async function openClip(clip: Clip, kind: "preview" | "download") {
    try {
      const response = await fetch(`/api/clips/${clip.id}/${kind}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Clip unavailable.");
      if (kind === "preview") setPreviews((previous) => ({ ...previous, [clip.id]: data.url }));
      else window.location.assign(data.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Clip unavailable.");
    }
  }

  return (
    <section className="panel-card">
      <div className="dash-heading">
        <div><span className="page-eyebrow">YOUR PROCESSING QUEUE</span><h1>My clips</h1><p>Job status refreshes automatically. A finished download link expires after ten minutes.</p></div>
        <span className="status-pill"><RefreshCw size={12} /> Live status</span>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <div className="empty-state"><span className="loading-line" style={{ width: 180 }} /></div>
        : jobs.length === 0 ? <div className="empty-state"><Film size={22} /><strong>No videos yet</strong><span>Upload a video to start processing its strongest moments.</span><Link className="button button-primary" href="/dashboard/upload">Upload a video</Link></div>
          : jobs.map((job) => {
            const upload = Array.isArray(job.uploads) ? job.uploads[0] : job.uploads;
            return (
              <article className="job-row" key={job.id}>
                <div className="job-icon"><Film size={18} /></div>
                <div>
                  <strong>{upload?.original_name || "Video"}</strong>
                  <small>{job.stage} · {formatKolkata(job.created_at)} · {job.output_format === "captions" ? "Captions" : "70:30 format"}</small>
                  {["uploading", "queued", "preparing", "transcribing", "selecting_moments", "rendering", "finalizing"].includes(job.status)
                    && <div className="progress-track" style={{ marginTop: 9, width: "min(100%,440px)" }}><i style={{ width: `${job.progress}%` }} /></div>}
                  {job.status === "failed" && <small className="form-error">Processing failed. Reserved plan allowance was restored.</small>}
                  {trialAds?.jobIds.includes(job.id) && inProgress(job.status) && <TrialAd enabled={trialAds.enabled} provider={trialAds.provider} publisherId={trialAds.publisherId} slotId={trialAds.slotIds.generation || Object.values(trialAds.slotIds).find(Boolean)} />}
                  {job.generated_clips?.filter((clip) => !clip.deleted_at).map((clip) => {
                    const remaining = serverNow === null ? 0 : Math.max(0, Math.floor((Date.parse(clip.download_expires_at) - serverNow) / 1000));
                    return (
                      <div className="panel-card" key={clip.id} style={{ marginTop: 10 }}>
                        <strong>{clip.title}</strong>
                        <small style={{ display: "block", color: "#8090a9", marginTop: 4 }}>{clip.duration_seconds.toFixed(1)} sec · Private access ends in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</small>
                        {previews[clip.id] && <video controls preload="metadata" src={previews[clip.id]} style={{ display: "block", width: "min(100%,300px)", maxHeight: 520, borderRadius: 12, marginTop: 10, background: "#050811" }} />}
                        <div className="job-actions" style={{ marginTop: 10 }}>
                          <button className="button button-outline" onClick={() => void openClip(clip, "preview")} disabled={remaining <= 0}>Preview</button>
                          <button className="button button-primary" onClick={() => void openClip(clip, "download")} disabled={remaining <= 0}><Download size={13} /> Download</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <span className={`status-pill ${job.status === "ready" ? "good" : job.status === "failed" ? "warning" : ""}`}>{job.status === "failed" && <AlertCircle size={12} />}{job.status}</span>
              </article>
            );
          })}
      <span className="field-hint">Countdown follows server timestamps. Each preview and download is checked against server time.</span>
    </section>
  );
}

function inProgress(status: string) {
  return ["uploading", "queued", "preparing", "transcribing", "selecting_moments", "rendering", "finalizing"].includes(status);
}

