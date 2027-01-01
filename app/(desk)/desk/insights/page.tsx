import Link from "next/link";
import { headers } from "next/headers";
import { getPayload } from "payload";
import config from "@payload-config";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { todayInShop } from "@/src/lib/desk/summary";
import { buildInsights, isRange, nowTimeInShop, rangeDates, RANGES, type Range } from "@/src/lib/desk/insights";
import { DeskLogin } from "../DeskLogin";
import { SignOut } from "../SignOut";
import { Stat } from "../DeskStat";
import { CutsChart } from "./CutsChart";

export const dynamic = "force-dynamic";

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0 });

const RANGE_LABEL: Record<Range, string> = { today: "Today", week: "This week", month: "This month" };

function shortDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  if (!user) return <DeskLogin />;

  const { range: rawRange } = await searchParams;
  const range: Range = isRange(rawRange) ? rawRange : "week";
  const today = todayInShop();
  const { start, end } = rangeDates(range, today);

  const bookings = await payload.find({
    collection: "bookings",
    where: {
      and: [
        { localDate: { greater_than_equal: start } },
        { localDate: { less_than_equal: end } },
        { status: { not_in: ["cancelled", "failed"] } },
      ],
    },
    sort: "localDate",
    limit: 2000,
    pagination: false,
    depth: 0,
    user,
    overrideAccess: false,
    select: {
      customerName: true,
      localDate: true,
      localStartTime: true,
      localEndTime: true,
      totalPrice: true,
      paymentStatus: true,
      paymentMethod: true,
      amountPaid: true,
    },
  });

  const s = buildInsights(range, bookings.docs, today, nowTimeInShop());
  const period = range === "today" ? shortDate(today) : `${shortDate(start)} – ${shortDate(end)}`;

  return (
    <div className="desk-shell">
      <header className="desk-header">
        <div className="desk-identity">
          <Brand />
          <span>THE DESK</span>
        </div>
        <div className="desk-header-actions">
          <ThemeToggle />
          <SignOut />
        </div>
      </header>
      <div className="desk-intro">
        <div>
          <span className="section-kicker">INSIGHTS</span>
          <h1>
            The cuts.
            <br />
            <span>By the numbers.</span>
          </h1>
        </div>
        <Link href="/desk" className="desk-site-link">
          <ArrowLeft size={18} aria-hidden="true" /> Back to the desk
        </Link>
      </div>

      <nav aria-label="Time period" className="insight-tabs">
        {RANGES.map((r) => (
          <Link key={r} href={`?range=${r}`} aria-current={r === range ? "page" : undefined}>
            {RANGE_LABEL[r]}
          </Link>
        ))}
      </nav>
      <p className="insight-period">{period}</p>

      <section aria-label="Summary" className="desk-stats">
        <Stat label="Cuts done" value={String(s.cuts)} sub={s.upcoming ? `${s.upcoming} coming up` : undefined} />
        <Stat label="Collected" value={usd(s.collected)} accent />
        <Stat
          label="Unpaid"
          value={String(s.unpaid)}
          sub={s.unpaid ? usd(s.unpaidAmount) : undefined}
          warn={s.unpaid > 0}
        />
      </section>
      <p className="desk-methods">
        Cash {usd(s.byMethod.cash)} · Cash App {usd(s.byMethod.cash_app)} · Apple Pay {usd(s.byMethod.apple_pay)} ·
        Other {usd(s.byMethod.other)}
        {s.noShows ? ` · ${s.noShows} no-show${s.noShows > 1 ? "s" : ""}` : ""}
      </p>

      <div className="desk-list-heading">
        <h2>{range === "today" ? "Cuts by hour" : "Cuts by day"}</h2>
        <span>{RANGE_LABEL[range]}</span>
      </div>
      <CutsChart buckets={s.buckets} title={`${RANGE_LABEL[range]}, ${period}`} />

      <div className="desk-list-heading">
        <h2>Not paid yet</h2>
        <span>{s.unpaid ? `${s.unpaid} to check` : "All settled"}</span>
      </div>
      {s.unpaidList.length === 0 ? (
        <p className="insight-empty">Every finished cut in this period is marked paid or no-show.</p>
      ) : (
        <ul className="insight-unpaid-list">
          {s.unpaidList.map((b) => (
            <li key={b.id}>
              <Link href={`/desk?date=${b.localDate}`}>
                <span>
                  <strong>{b.customerName}</strong>
                  <small>
                    {shortDate(b.localDate as string)} · {clock(b.localStartTime ?? "00:00")}
                  </small>
                </span>
                <span>{usd(b.totalPrice ?? 0)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
