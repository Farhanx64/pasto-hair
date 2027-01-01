import type { Metadata } from "next";

import { Footer } from "@/components/layout/Footer";
import { Barcode } from "@/components/ui/Brand";

import { VerifySignIn } from "./VerifySignIn";

// Sign-in links must never be indexed, and the page must not leak its URL in
// a Referer. The token itself is in the fragment, which the server never sees.
export const metadata: Metadata = {
  title: "Sign in — Pasto Hair",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function VerifyPage() {
  return (
    <>
      <div className="utility-page">
        <div className="utility-card">
          <div className="section-meta">
            <span>YOUR ACCOUNT / SIGN IN</span>
            <Barcode />
          </div>
          <p className="font-[family-name:var(--font-oswald)] text-[11px] font-semibold uppercase tracking-[0.18em] text-accent text-center">
            Your account
          </p>
          <h1 className="mt-3 mb-6 font-[family-name:var(--font-oswald)] text-3xl font-semibold uppercase tracking-[0.04em] text-champagne text-center">
            Sign in to Pasto Hair
          </h1>
          <VerifySignIn />
        </div>
      </div>
      <Footer hideMobileCTA />
    </>
  );
}
