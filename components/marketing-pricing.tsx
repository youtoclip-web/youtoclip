import Link from "next/link";
import { ArrowRight, Check, CircleHelp } from "lucide-react";

const plans = [
  {
    name: "Free trial",
    price: "₹0",
    label: "No payment",
    summary: "Try the workflow after email confirmation. No phone OTP is used.",
    details: [
      "3 uploads total · maximum 1 per day",
      "Up to 15 minutes per video",
      "5 clips per video · 15 clips total",
      "48 hours from first successful use",
      "Unused allowance carries forward during trial",
      "Ads shown during generation",
    ],
    review: "One trial per submitted phone number. Phone ownership is not verified.",
    featured: false,
  },
  {
    name: "24-hour pass",
    price: "₹49",
    label: "One-time",
    summary: "Multiple video uploads during the 24-hour access period.",
    details: [
      "Valid for exactly 24 hours from activation",
      "5 clips per video",
      "Ads shown during generation",
    ],
    review: "Maximum video duration is awaiting confirmation; purchases remain disabled.",
    featured: false,
  },
  {
    name: "Two-video package",
    price: "₹199",
    label: "One-time",
    summary: "A two-upload package with your choice of clip count.",
    details: [
      "2 uploads · up to 30 minutes per video",
      "Choose 10, 12, or 15 clips per video",
    ],
    review: "Expiry and final commercial terms need confirmation; this plan is not available yet.",
    featured: false,
  },
  {
    name: "Weekly",
    price: "₹499",
    label: "One-time · 7 days",
    summary: "One-time access for a seven-day period.",
    details: [
      "Valid for exactly 7 days from activation",
      "Up to 2 uploads per rolling 24 hours",
      "Up to 30 minutes per video · 5 clips per video",
      "Up to 14 videos and 70 clips total",
      "Unused daily upload allowance does not carry forward",
    ],
    review: "No recurring subscription.",
    featured: true,
  },
];

export function MarketingPricing() {
  return (
    <div className="marketing-pricing-inner">
      <div className="marketing-section-heading marketing-section-heading-centered">
        <p className="marketing-eyebrow">SIMPLE, VISIBLE PLAN RULES</p>
        <h2>Start free.<br /><em>Choose what fits.</em></h2>
        <p>One-time plans only. This page explains current plan rules and does not start a payment.</p>
      </div>
      <div className="marketing-plan-grid">
        {plans.map((plan) => (
          <article className={`marketing-plan-card${plan.featured ? " marketing-plan-featured" : ""}`} key={plan.name}>
            {plan.featured && <span className="marketing-plan-badge">7 days</span>}
            <span className="marketing-plan-label">{plan.label}</span>
            <h3>{plan.name}</h3>
            <p className="marketing-plan-summary">{plan.summary}</p>
            <p className="marketing-plan-price">{plan.price}</p>
            <ul>{plan.details.map((detail) => <li key={detail}><Check size={15} /> <span>{detail}</span></li>)}</ul>
            <p className="marketing-plan-review"><CircleHelp size={15} /> <span>{plan.review}</span></p>
            <Link className={`marketing-button ${plan.name === "Free trial" ? "marketing-button-primary" : "marketing-button-neutral"}`} href="/signup" prefetch>
              {plan.name === "Free trial" ? "Start Free Trial" : "Create an account"}<ArrowRight size={15} />
            </Link>
          </article>
        ))}
      </div>
      <p className="marketing-pricing-disclaimer">Plan overview only. No payment is initiated here. Paid-plan purchase readiness and unconfirmed commercial terms must be reviewed before checkout is offered. Taxes and fees are not included in this summary.</p>
    </div>
  );
}
