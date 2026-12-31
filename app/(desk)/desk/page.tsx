import { Brand } from "@/components/ui/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import Link from "next/link";
import { headers } from "next/headers";
import { getPayload } from "payload";
import config from "@payload-config";
import {
  ChevronLeft,
  ChevronRight,
  Phone,
  MessageCircle,
  CalendarDays,
  ArrowUpRight,
  Scissors,
  BarChart3,
} from "lucide-react";
import {
  isIsoDate,
  shiftDate,
  summarizeDay,
  todayInShop,
} from "@/src/lib/desk/summary";
import { DeskLogin } from "./DeskLogin";
import { PaymentButtons } from "./PaymentButtons";
import { SignOut } from "./SignOut";
import { AddAppointment } from "./AddAppointment";
import { DeleteAppointment } from "./DeleteAppointment";
import { Stat } from "./DeskStat";

export const dynamic = "force-dynamic";

const usd = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 1 ? 2 : 0,
  });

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

export default async function DeskPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await headers() });
  if (!user) return <DeskLogin />;

  const { date: rawDate } = await searchParams;
  const today = todayInShop();
  const date = isIsoDate(rawDate) ? rawDate : today;

  const [bookings, services, addons] = await Promise.all([
    payload.find({
      collection: "bookings",
      where: {
        localDate: { equals: date },
        status: { not_in: ["cancelled", "failed"] },
      },
      sort: "localStartTime",
      limit: 100,
      depth: 0,
      user,
      overrideAccess: false,
    }),
    payload.find({
      collection: "services",
      sort: "sortOrder",
      limit: 100,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: "addons",
      where: { active: { equals: true } },
      sort: "sortOrder",
      limit: 100,
      depth: 0,
      overrideAccess: true,
    }),
  ]);

  const serviceName = new Map<string, string>();
  for (const s of services.docs as {
    id: string | number;
    name?: string | null;
  }[]) {
    if (s.name) serviceName.set(String(s.id), s.name);
  }

  const docs = bookings.docs;
  const s = summarizeDay(docs);
  const isToday = date === today;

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
          <span className="section-kicker">SHOP OPERATIONS</span>
          <h1>
            Your day.
            <br />
            <span>All lined up.</span>
          </h1>
        </div>
        <div className="desk-intro-links">
          <Link href="/desk/insights" className="desk-site-link">
            Insights <BarChart3 size={18} aria-hidden="true" />
          </Link>
          <Link href="/" className="desk-site-link">
            Public site <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <nav aria-label="Day" className="desk-day-nav">
        <Link
          href={`?date=${shiftDate(date, -1)}`}
          aria-label="Previous day"
          className="desk-day-arrow"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="text-center">
          <h2 className="desk-day-title">
            <CalendarDays size={19} aria-hidden="true" />
            {isToday ? "Today" : longDate(date)}
          </h2>
          {isToday ? (
            <p className="text-sm text-muted">{longDate(date)}</p>
          ) : (
            <Link href="?" className="desk-today-link">
              Back to today
            </Link>
          )}
        </div>
        <Link
          href={`?date=${shiftDate(date, 1)}`}
          aria-label="Next day"
          className="desk-day-arrow"
        >
          <ChevronRight size={20} />
        </Link>
      </nav>

      <section aria-label="Day summary" className="desk-stats">
        <Stat
          label="Booked"
          value={String(s.appointments)}
          sub={usd(s.expected)}
        />
        <Stat label="Collected" value={usd(s.collected)} accent />
        <Stat
          label="Unpaid"
          value={String(s.unpaid)}
          sub={s.unpaid ? usd(s.unpaidAmount) : undefined}
          warn={s.unpaid > 0 && date < today}
        />
      </section>
      <p className="desk-methods">
        Cash {usd(s.byMethod.cash)} · Cash App {usd(s.byMethod.cash_app)} · Apple Pay {usd(s.byMethod.apple_pay)} ·
        Other {usd(s.byMethod.other)}
        {s.noShows ? ` · ${s.noShows} no-show${s.noShows > 1 ? "s" : ""}` : ""}
      </p>

      <div className="desk-list-heading">
        <h2>The appointments</h2>
        <span>{s.appointments} on the books</span>
      </div>
      <AddAppointment
        date={date}
        services={services.docs
          .filter((svc) => svc.active)
          .map((svc) => ({
            id: String(svc.id),
            name: svc.name,
            price: svc.price,
            durationMinutes: svc.durationMinutes,
          }))}
        addons={addons.docs.map((a) => ({
          id: String(a.id),
          name: a.name,
          price: a.price,
          durationMinutes: a.durationMinutes,
          services: a.services ?? [],
        }))}
      />
      <ol className="desk-appointments">
        {docs.length === 0 && (
          <li className="desk-empty">
            <Scissors size={32} aria-hidden="true" />
            <h3>A little breathing room.</h3>
            No appointments this day.
          </li>
        )}
        {docs.map((b) => (
          <li
            key={b.id}
            className="desk-appointment"
            data-payment={b.paymentStatus ?? "unpaid"}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="desk-time">
                  {clock(b.localStartTime)} – {clock(b.localEndTime)}
                </p>
                <h3 className="desk-customer">{b.customerName}</h3>
                <p className="text-sm text-muted">
                  {[
                    serviceName.get(b.service) ?? b.service,
                    ...(b.addons ?? []).map((a) => a.addon).filter(Boolean),
                  ].join(" + ")}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="desk-price">{usd(b.totalPrice ?? 0)}</p>
                {b.customerPhone && (
                  <div className="mt-1 flex justify-end">
                    <a
                      href={`sms:${b.customerPhone.replace(/[^\d+]/g, "")}`}
                      aria-label={`Text ${b.customerName}`}
                      className="inline-grid h-11 w-11 place-items-center rounded-full text-accent"
                    >
                      <MessageCircle size={18} />
                    </a>
                    <a
                      href={`tel:${b.customerPhone.replace(/[^\d+]/g, "")}`}
                      aria-label={`Call ${b.customerName}`}
                      className="inline-grid h-11 w-11 place-items-center rounded-full text-accent"
                    >
                      <Phone size={18} />
                    </a>
                  </div>
                )}
              </div>
            </div>
            {b.notes && <p className="desk-booking-note">“{b.notes}”</p>}
            <PaymentButtons
              id={b.id}
              total={b.totalPrice ?? 0}
              status={b.paymentStatus ?? "unpaid"}
              method={b.paymentMethod ?? null}
              amountPaid={b.amountPaid ?? null}
            />
            <DeleteAppointment
              id={b.id}
              label={`${b.customerName}'s ${clock(b.localStartTime)} appointment`}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
