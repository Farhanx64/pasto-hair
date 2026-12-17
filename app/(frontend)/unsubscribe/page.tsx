import { Footer } from "@/components/layout/Footer";
import { Barcode } from "@/components/ui/Brand";
import Link from "next/link";

import { verifyUnsubscribe } from "@/src/lib/marketing/unsubscribe";

import { UnsubscribeConfirm } from "./UnsubscribeConfirm";

// Node.js runtime (never edge). On Cloudflare this runs under nodejs_compat.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Unsubscribe — Pasto Hair",
  robots: { index: false, follow: false },
};

type Args = {
  // Async in this Next version — must be awaited before use.
  searchParams: Promise<{ e?: string; t?: string }>;
};

export default async function UnsubscribePage({ searchParams }: Args) {
  const { e, t } = await searchParams;
  const email = verifyUnsubscribe(e, t);

  return (
    <>
      <div className="utility-page">
        <div className="utility-card">
          <div className="section-meta">
            <span>YOUR INBOX / YOUR CALL</span>
            <Barcode />
          </div>
          <h1 className="font-[family-name:var(--font-oswald)] text-2xl uppercase tracking-[0.05em] text-foreground">
            {email ? "Unsubscribe" : "Link not valid"}
          </h1>
          <p className="mt-3 font-[family-name:var(--font-montserrat)] text-sm leading-6 text-muted wrap-anywhere">
            {email ? (
              <>
                Stop promo emails to{" "}
                <span className="text-foreground">{email}</span>? You&rsquo;ll
                still get confirmations for appointments you book.
              </>
            ) : (
              <>
                This link is incomplete. Reply &ldquo;unsubscribe&rdquo; to the
                email and we&rsquo;ll take you off the list.
              </>
            )}
          </p>
          {email && e && t ? (
            <UnsubscribeConfirm e={e} t={t} />
          ) : (
            <Link
              href="/"
              className="mt-7 inline-block font-[family-name:var(--font-montserrat)] text-xs font-semibold uppercase tracking-[0.1em] text-accent"
            >
              Back to site
            </Link>
          )}
        </div>
      </div>
      <Footer hideMobileCTA />
    </>
  );
}
