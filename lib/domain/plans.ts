import { serverEnv } from "@/lib/env";
import { FREE_TRIAL_CLIPS_PER_VIDEO } from "@/lib/domain/plan-limits";

export { FREE_TRIAL_CLIPS_PER_VIDEO } from "@/lib/domain/plan-limits";

export type PlanCode = "free_trial" | "pass_24h" | "two_video_199" | "weekly_499";
export type OutputFormat = "captions" | "split_70_30";

export type Plan = {
  code: PlanCode;
  name: string;
  priceInr: number;
  description: string;
  active: boolean;
  purchasable: boolean;
  durationLabel: string;
  maxDurationSeconds?: number;
  clipsPerVideo: number | "selectable";
  maxUploads?: number;
  maxUploadsPerKolkataDay?: number;
  maxUploadsPerRolling24h?: number;
  maxClipsTotal?: number;
  adSupported: boolean;
  notice?: string;
};

export function getPlans(passMaxDurationSeconds = serverEnv.pass24hMaxVideoSeconds): Plan[] {
  return [
    {
      code: "free_trial",
      name: "Free trial",
      priceInr: 0,
      description: "Try the full clip workflow after email confirmation. A submitted phone number limits repeat trial claims; it is not phone-verified.",
      active: true,
      purchasable: false,
      durationLabel: "Up to 15 minutes per video",
      maxDurationSeconds: 15 * 60,
      clipsPerVideo: FREE_TRIAL_CLIPS_PER_VIDEO,
      maxUploads: 3,
      maxUploadsPerKolkataDay: 1,
      maxClipsTotal: 15,
      adSupported: true,
    },
    {
      code: "pass_24h",
      name: "24-hour pass",
      priceInr: 49,
      description: "Multiple uploads during a one-time 24-hour pass.",
      active: Boolean(passMaxDurationSeconds),
      purchasable: Boolean(passMaxDurationSeconds),
      durationLabel: passMaxDurationSeconds ? `Up to ${Math.floor(passMaxDurationSeconds / 60)} minutes per video` : "Video duration limit awaiting confirmation",
      maxDurationSeconds: passMaxDurationSeconds,
      clipsPerVideo: 5,
      adSupported: true,
      notice: passMaxDurationSeconds ? undefined : "Purchases stay disabled until the maximum video duration is confirmed.",
    },
    {
      code: "two_video_199",
      name: "2-video package",
      priceInr: 199,
      description: "Choose 10, 12, or 15 clips for each video.",
      active: false,
      purchasable: false,
      durationLabel: "Up to 30 minutes per video",
      maxDurationSeconds: 30 * 60,
      clipsPerVideo: "selectable",
      maxUploads: 2,
      adSupported: false,
      notice: "Not available until expiry and final commercial rules are confirmed.",
    },
    {
      code: "weekly_499",
      name: "Weekly",
      priceInr: 499,
      description: "One-time access for seven days, with a fresh rolling upload allowance.",
      active: true,
      purchasable: true,
      durationLabel: "Up to 30 minutes per video",
      maxDurationSeconds: 30 * 60,
      clipsPerVideo: 5,
      maxUploads: 14,
      maxUploadsPerRolling24h: 2,
      maxClipsTotal: 70,
      adSupported: false,
    },
  ];
}

export function getPlan(code: PlanCode) {
  return getPlans().find((plan) => plan.code === code)!;
}

export function validateClipCount(code: PlanCode, count: number) {
  if (!Number.isInteger(count) || count < 1) return false;
  const plan = getPlan(code);
  if (plan.clipsPerVideo === "selectable") return [10, 12, 15].includes(count);
  return count <= plan.clipsPerVideo;
}

export function canPurchase(code: PlanCode) {
  return getPlan(code).purchasable;
}

export function validateVideoDuration(code: PlanCode, durationSeconds: number) {
  const plan = getPlan(code);
  if (!plan.active) return false;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return false;
  if (plan.maxDurationSeconds === undefined) return false;
  return durationSeconds <= plan.maxDurationSeconds;
}
