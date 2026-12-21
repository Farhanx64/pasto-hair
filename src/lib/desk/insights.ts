import { shiftDate } from "./summary";
import type { PaymentMethod, PaymentStatus } from "./summary";

export type Range = "today" | "week" | "month";
export const RANGES: Range[] = ["today", "week", "month"];
export const isRange = (v: unknown): v is Range => RANGES.includes(v as Range);

export interface InsightBooking {
  id: string | number;
  customerName?: string | null;
  localDate?: string | null;
  localStartTime?: string | null;
  localEndTime?: string | null;
  totalPrice?: number | null;
  paymentStatus?: PaymentStatus | null;
  paymentMethod?: PaymentMethod | null;
  amountPaid?: number | null;
}

export interface Bucket {
  key: string;
  label: string;
  paid: number;
  unpaid: number;
  upcoming: number;
  noShow: number;
}

export interface Insights {
  start: string;
  end: string;
  buckets: Bucket[];
  cuts: number;
  paid: number;
  unpaid: number;
  upcoming: number;
  noShows: number;
  collected: number;
  unpaidAmount: number;
  byMethod: Record<PaymentMethod, number>;
  unpaidList: InsightBooking[];
}

const money = (n: number) => Math.round(n * 100) / 100;

function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function rangeDates(range: Range, today: string): { start: string; end: string } {
  if (range === "today") return { start: today, end: today };
  if (range === "week") {
    const start = shiftDate(today, -((weekday(today) + 6) % 7));
    return { start, end: shiftDate(start, 6) };
  }
  const start = `${today.slice(0, 8)}01`;
  const next = new Date(`${start}T12:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: shiftDate(next.toISOString().slice(0, 10), -1) };
}

function hourLabel(h: number): string {
  return `${((h + 11) % 12) + 1}${h < 12 ? "a" : "p"}`;
}

function emptyBuckets(range: Range, start: string, end: string, bookings: InsightBooking[]): Bucket[] {
  const blank = (key: string, label: string): Bucket => ({ key, label, paid: 0, unpaid: 0, upcoming: 0, noShow: 0 });
  if (range === "today") {
    const hours = bookings.map((b) => Number((b.localStartTime ?? "12:00").slice(0, 2)));
    const first = Math.min(9, ...hours);
    const last = Math.max(21, ...hours);
    const out: Bucket[] = [];
    for (let h = first; h <= last; h++) out.push(blank(String(h).padStart(2, "0"), hourLabel(h)));
    return out;
  }
  const out: Bucket[] = [];
  for (let d = start; d <= end; d = shiftDate(d, 1)) {
    const label =
      range === "week"
        ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })
        : String(Number(d.slice(8)));
    out.push(blank(d, label));
  }
  return out;
}

export function isOverdue(b: InsightBooking, today: string, nowTime: string): boolean {
  if ((b.paymentStatus ?? "unpaid") !== "unpaid" || !b.localDate) return false;
  if (b.localDate < today) return true;
  return b.localDate === today && (b.localEndTime ?? "24:00") <= nowTime;
}

export function buildInsights(
  range: Range,
  bookings: InsightBooking[],
  today: string,
  nowTime: string,
): Insights {
  const { start, end } = rangeDates(range, today);
  const inRange = bookings.filter((b) => b.localDate && b.localDate >= start && b.localDate <= end);
  const buckets = emptyBuckets(range, start, end, inRange);
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  const byMethod: Record<PaymentMethod, number> = { cash: 0, cash_app: 0, apple_pay: 0, other: 0 };
  const unpaidList: InsightBooking[] = [];
  let collected = 0;
  let unpaidAmount = 0;

  for (const b of inRange) {
    const key = range === "today" ? (b.localStartTime ?? "12:00").slice(0, 2) : (b.localDate as string);
    const bucket = byKey.get(key);
    if (!bucket) continue;
    const status = b.paymentStatus ?? "unpaid";
    const total = b.totalPrice ?? 0;
    if (status === "no_show") bucket.noShow++;
    else if (status === "paid") {
      bucket.paid++;
      const amount = b.amountPaid ?? total;
      collected += amount;
      byMethod[b.paymentMethod ?? "other"] += amount;
    } else if (isOverdue(b, today, nowTime)) {
      bucket.unpaid++;
      unpaidAmount += total;
      unpaidList.push(b);
    } else bucket.upcoming++;
  }

  const sum = (k: keyof Pick<Bucket, "paid" | "unpaid" | "upcoming" | "noShow">) =>
    buckets.reduce((n, b) => n + b[k], 0);
  const paid = sum("paid");
  const unpaid = sum("unpaid");
  unpaidList.sort((a, b) =>
    `${a.localDate}${a.localStartTime}`.localeCompare(`${b.localDate}${b.localStartTime}`),
  );

  return {
    start,
    end,
    buckets,
    cuts: paid + unpaid,
    paid,
    unpaid,
    upcoming: sum("upcoming"),
    noShows: sum("noShow"),
    collected: money(collected),
    unpaidAmount: money(unpaidAmount),
    byMethod: {
      cash: money(byMethod.cash),
      cash_app: money(byMethod.cash_app),
      apple_pay: money(byMethod.apple_pay),
      other: money(byMethod.other),
    },
    unpaidList,
  };
}

export function nowTimeInShop(now = new Date()): string {
  const t = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return t;
}
