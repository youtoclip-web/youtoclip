import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import UpgradePage from "@/app/dashboard/upgrade/page";

describe("dashboard checkout readiness", () => {
  it("does not show a purchase action until payment readiness is verified", () => {
    const markup = renderToStaticMarkup(createElement(UpgradePage));

    expect(markup).toContain("Checkout setup pending");
    expect(markup).toContain("Purchase is disabled until payment credentials are configured and checkout is verified.");
    expect(markup).not.toContain("Purchase one-time access");
  });
});
