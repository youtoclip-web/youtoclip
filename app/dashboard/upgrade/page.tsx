import { CheckoutButton } from "@/components/checkout-button";
import { getPlans } from "@/lib/domain/plans";
import { integrationStatus } from "@/lib/env";
import Link from "next/link";

export default function Page() {
  const paymentsReady = integrationStatus().paymentsReady;

  return <>
    <div className="dash-heading">
      <div>
        <span className="page-eyebrow">ONE-TIME ACCESS</span>
        <h1>Choose a plan</h1>
        <p>Checkout remains unavailable until test credentials and hosted checkout verification are ready.</p>
      </div>
    </div>
    <div className="pricing-grid">
      {getPlans().map((plan) => {
        const paidAndPurchasable = plan.purchasable && plan.priceInr > 0;
        const checkoutEnabled = paidAndPurchasable && paymentsReady;
        const freeTrial = plan.code === "free_trial";
        const statusLabel = freeTrial
          ? "Email confirmation"
          : !plan.purchasable
            ? "Unavailable"
            : checkoutEnabled
              ? "Available"
              : "Checkout setup pending";

        return <article className="pricing-card" key={plan.code}>
          <span className={`status-pill ${checkoutEnabled ? "good" : "warning"}`}>{statusLabel}</span>
          <h2>{plan.name}</h2>
          <div className="pricing-price">₹{plan.priceInr}</div>
          <p>{plan.description}</p>
          <ul>
            <li>{plan.durationLabel}</li>
            <li>{plan.clipsPerVideo === "selectable" ? "10, 12 or 15 clips" : "5 clips per video"}</li>
          </ul>
          {freeTrial ? <>
            <p className="pricing-note">Confirm your email to activate the free trial. The submitted phone number is used for trial eligibility, but is not phone-verified.</p>
            <Link className="button button-outline" href="/signup">Start free trial</Link>
          </> : checkoutEnabled ? <CheckoutButton planCode={plan.code as "pass_24h" | "two_video_199" | "weekly_499"} />
            : paidAndPurchasable ? <p className="pricing-note">Purchase is disabled until payment credentials are configured and checkout is verified.</p>
              : <>
                <p className="pricing-note">{plan.notice || "This plan is currently unavailable."}</p>
                <Link className="button button-outline" href={plan.priceInr ? "/pricing" : "/signup"}>
                  {plan.priceInr ? "View details" : "Create account"}
                </Link>
              </>}
        </article>;
      })}
    </div>
    <p className="pricing-note">No recurring subscriptions. GST and payment fee terms are not included here. Checkout is unavailable until verified test credentials are configured.</p>
  </>;
}
