import { Footer } from "@/components/layout/Footer";
import { Barcode } from "@/components/ui/Brand";
import Link from "next/link";
import config from "@payload-config";
import { getPayload } from "payload";

import { nyLocalToISO } from "@/src/lib/calendar/index";

import { CancelConfirm } from "./CancelConfirm";

// Node.js runtime (never edge). On Cloudflare this runs under nodejs_compat.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cancellation links must never be indexed or prefetched into existence.
export const metadata = {
  title: "Cancel appointment — Pasto Hair",
  robots: { index: false, follow: false },
};

type Args = {
  // Async in this Next version — must be awaited before use.
  params: Promise<{ token: string }>;
};

// Request-time clock, matching the account page's server-rendered date checks.
const now = () => Date.now();

function formatDateLong(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${m.toString().padStart(2, "0")} ${period}`;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="utility-page">
        <div className="utility-card">
          <div className="section-meta">
            <span>APPOINTMENT / UPDATE</span>
            <Barcode />
          </div>
          {children}
        </div>
      </div>
      <Footer hideMobileCTA />
    </>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <Shell>
      <div className="text-left">
        <h1 className="font-[family-name:var(--font-oswald)] text-2xl uppercase tracking-[0.05em] text-foreground">
          {title}
        </h1>
        <p className="mt-3 font-[family-name:var(--font-montserrat)] text-sm leading-6 text-muted">
          {body}
        </p>
        <Link
          href="/"
          className="mt-7 inline-block font-[family-name:var(--font-montserrat)] text-xs font-semibold uppercase tracking-[0.1em] text-accent"
        >
          Back to site
        </Link>
      </div>
    </Shell>
  );
}

export default async function CancelPage({ params }: Args) {
  const { token } = await params;

  const payload = await getPayload({ config });

  const found = await payload.find({
    collection: "bookings",
    where: { cancelToken: { equals: token } },
    limit: 1,
  });

  const booking = found.docs[0];

  if (!booking) {
    return (
      <Message
        title="Link not valid"
        body="This cancellation link doesn't match a booking. It may have already been used, or the address may have been mistyped. Give us a call and we'll sort it."
      />
    );
  }

  if (booking.status === "cancelled") {
    return (
      <Message
        title="Already cancelled"
        body={`Your ${formatDateLong(booking.localDate)} appointment has been cancelled. Nothing more to do — that time is back on the books.`}
      />
    );
  }

  const bookingSettings = await payload.findGlobal({
    slug: "booking-settings",
  });
  const cutoffMinutes = bookingSettings.cancelCutoffMinutes ?? 90;

  // Mirror of the server-side cutoff in /api/cancel. Presentation only — the
  // route enforces it for real. nyLocalToISO is used rather than parsing the
  // date directly, because a bare `new Date("2026-07-23T20:15:00")` resolves in
  // the *server's* timezone, not New York's.
  const startMs = new Date(
    nyLocalToISO(booking.localDate, booking.localStartTime),
  ).getTime();
  const tooLate = now() >= startMs - cutoffMinutes * 60 * 1000;

  const addons = (booking.addons ?? [])
    .map((a: { addon?: string | null }) => a.addon)
    .filter(Boolean) as string[];

  return (
    <Shell>
      <div className="cancel-details">
        <p className="font-[family-name:var(--font-oswald)] text-[11px] font-semibold uppercase tracking-[0.18em] text-destructive">
          Cancel appointment
        </p>

        <h1 className="mt-3 font-[family-name:var(--font-oswald)] text-3xl font-semibold tracking-[0.02em] text-champagne">
          {formatDateLong(booking.localDate)}
        </h1>
        <p className="mt-1.5 font-[family-name:var(--font-montserrat)] text-base font-semibold text-foreground">
          {formatTime(booking.localStartTime)} –{" "}
          {formatTime(booking.localEndTime)} ET
        </p>

        <div className="mt-6 rounded-xl border border-[rgb(var(--tint-rgb)/0.08)] bg-bg-elevated p-5">
          <dl className="space-y-2.5 font-[family-name:var(--font-montserrat)] text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Service</dt>
              <dd className="text-right font-medium text-foreground">
                {booking.service}
                {addons.length > 0 && (
                  <span className="text-muted"> + {addons.join(", ")}</span>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Booked for</dt>
              <dd className="text-right font-medium text-foreground">
                {booking.customerName}
              </dd>
            </div>
          </dl>
        </div>

        {tooLate ? (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-[rgb(var(--destructive-rgb)/0.3)] bg-[rgb(var(--destructive-rgb)/0.08)] p-4 font-[family-name:var(--font-montserrat)] text-sm leading-6 text-foreground"
          >
            It&rsquo;s too close to your appointment to cancel online. Please
            give us a call and we&rsquo;ll take care of it.
          </p>
        ) : (
          <CancelConfirm token={token} />
        )}
      </div>
    </Shell>
  );
}
