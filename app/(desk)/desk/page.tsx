import Link from "next/link";
import { headers } from "next/headers";
import { getPayload } from "payload";
import config from "@payload-config";
import { ChevronLeft, ChevronRight, Phone } from "lucide-react";
import { isIsoDate, shiftDate, summarizeDay, todayInShop } from "@/src/lib/desk/summary";
import { DeskLogin } from "./DeskLogin";
import { PaymentButtons } from "./PaymentButtons";
import { SignOut } from "./SignOut";

export const dynamic = "force-dynamic";

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0 });

function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function longDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  if (!user) return <DeskLogin />;

  const { date: rawDate } = await searchParams;
  const today = todayInShop();
  const date = isIsoDate(rawDate) ? rawDate : today;

  const [bookings, services] = await Promise.all([
    payload.find({
      collection: "bookings",
      where: { localDate: { equals: date }, status: { not_in: ["cancelled", "failed"] } },
      sort: "localStartTime",
      limit: 100,
      depth: 0,
      user,
      overrideAccess: false,
    }),
    payload.find({ collection: "services", limit: 100, depth: 0, overrideAccess: true }),
  ]);

  const serviceName = new Map<string, string>();
  for (const s of services.docs as { id: string | number; name?: string | null }[]) {
    if (s.name) serviceName.set(String(s.id), s.name);
  }

  const docs = bookings.docs;
  const s = summarizeDay(docs);
  const isToday = date === today;

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-5">
      <header className="flex items-center justify-between">
        <span className="font-heading text-lg font-semibold uppercase tracking-widest text-accent">Pasto Desk</span>
        <SignOut />
      </header>

      <nav aria-label="Day" className="mt-5 flex items-center justify-between gap-2">
        <Link
          href={`?date=${shiftDate(date, -1)}`}
          aria-label="Previous day"
          className="grid h-11 w-11 place-items-center rounded-full border border-[rgb(var(--tint-rgb)/0.15)]"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="text-center">
          <h1 className="font-heading text-2xl font-semibold uppercase">{isToday ? "Today" : longDate(date)}</h1>
          {isToday ? (
            <p className="text-sm text-muted">{longDate(date)}</p>
          ) : (
            <Link href="?" className="text-sm text-accent underline-offset-4 hover:underline">
              Back to today
            </Link>
          )}
        </div>
        <Link
          href={`?date=${shiftDate(date, 1)}`}
          aria-label="Next day"
          className="grid h-11 w-11 place-items-center rounded-full border border-[rgb(var(--tint-rgb)/0.15)]"
        >
          <ChevronRight size={20} />
        </Link>
      </nav>

      <section aria-label="Day summary" className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="Booked" value={String(s.appointments)} sub={usd(s.expected)} />
        <Stat label="Collected" value={usd(s.collected)} accent />
        <Stat
          label="Unpaid"
          value={String(s.unpaid)}
          sub={s.unpaid ? usd(s.unpaidAmount) : undefined}
          warn={s.unpaid > 0 && date < today}
        />
      </section>
      <p className="mt-2 text-center text-sm text-muted">
        Cash {usd(s.byMethod.cash)} · Apple Pay {usd(s.byMethod.apple_pay)} · Other {usd(s.byMethod.other)}
        {s.noShows ? ` · ${s.noShows} no-show${s.noShows > 1 ? "s" : ""}` : ""}
      </p>

      <ol className="mt-6 space-y-3">
        {docs.length === 0 && (
          <li className="rounded-2xl border border-[rgb(var(--tint-rgb)/0.08)] p-6 text-center text-muted">
            No appointments this day.
          </li>
        )}
        {docs.map((b) => (
          <li key={b.id} className="rounded-2xl border border-[rgb(var(--tint-rgb)/0.08)] bg-bg-elevated p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-muted">
                  {clock(b.localStartTime)} – {clock(b.localEndTime)}
                </p>
                <p className="truncate text-lg font-semibold">{b.customerName}</p>
                <p className="text-sm text-muted">
                  {[serviceName.get(b.service) ?? b.service, ...(b.addons ?? []).map((a) => a.addon).filter(Boolean)].join(
                    " + ",
                  )}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-heading text-xl font-semibold">{usd(b.totalPrice ?? 0)}</p>
                {b.customerPhone && (
                  <a
                    href={`tel:${b.customerPhone.replace(/[^\d+]/g, "")}`}
                    aria-label={`Call ${b.customerName}`}
                    className="mt-1 inline-grid h-11 w-11 place-items-center rounded-full text-accent"
                  >
                    <Phone size={18} />
                  </a>
                )}
              </div>
            </div>
            {b.notes && <p className="mt-2 text-sm text-muted">“{b.notes}”</p>}
            <PaymentButtons
              id={b.id}
              total={b.totalPrice ?? 0}
              status={b.paymentStatus ?? "unpaid"}
              method={b.paymentMethod ?? null}
              amountPaid={b.amountPaid ?? null}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  accent,
  warn,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
  warn?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[rgb(var(--tint-rgb)/0.08)] bg-bg-elevated px-3 py-3 text-center">
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
      <p
        className={`font-heading text-2xl font-semibold ${accent ? "text-accent" : ""} ${warn ? "text-[var(--destructive)]" : ""}`}
      >
        {value}
      </p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}
