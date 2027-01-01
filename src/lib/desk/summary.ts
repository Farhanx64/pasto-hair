export type PaymentStatus = "unpaid" | "paid" | "no_show";
export type PaymentMethod = "cash" | "cash_app" | "apple_pay" | "other";

export interface DeskBooking {
  totalPrice?: number | null;
  paymentStatus?: PaymentStatus | null;
  paymentMethod?: PaymentMethod | null;
  amountPaid?: number | null;
}

export interface DaySummary {
  appointments: number;
  expected: number;
  collected: number;
  byMethod: Record<PaymentMethod, number>;
  unpaid: number;
  unpaidAmount: number;
  noShows: number;
}

const money = (n: number) => Math.round(n * 100) / 100;

export function summarizeDay(bookings: DeskBooking[]): DaySummary {
  const byMethod: Record<PaymentMethod, number> = { cash: 0, cash_app: 0, apple_pay: 0, other: 0 };
  let expected = 0;
  let collected = 0;
  let unpaid = 0;
  let unpaidAmount = 0;
  let noShows = 0;

  for (const b of bookings) {
    const total = b.totalPrice ?? 0;
    const status = b.paymentStatus ?? "unpaid";
    if (status === "no_show") {
      noShows++;
      continue;
    }
    expected += total;
    if (status === "paid") {
      const amount = b.amountPaid ?? total;
      collected += amount;
      byMethod[b.paymentMethod ?? "other"] += amount;
    } else {
      unpaid++;
      unpaidAmount += total;
    }
  }

  return {
    appointments: bookings.length,
    expected: money(expected),
    collected: money(collected),
    byMethod: {
      cash: money(byMethod.cash),
      cash_app: money(byMethod.cash_app),
      apple_pay: money(byMethod.apple_pay), other: money(byMethod.other) },
    unpaid,
    unpaidAmount: money(unpaidAmount),
    noShows,
  };
}

export function todayInShop(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const isIsoDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
