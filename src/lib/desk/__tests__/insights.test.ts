import { describe, expect, it } from "vitest";
import { buildInsights, isOverdue, rangeDates } from "../insights";

describe("rangeDates", () => {
  it("covers Monday to Sunday for the week", () => {
    expect(rangeDates("week", "2026-12-23")).toEqual({ start: "2026-12-21", end: "2026-12-27" });
    expect(rangeDates("week", "2026-12-27")).toEqual({ start: "2026-12-21", end: "2026-12-27" });
  });
  it("covers the whole month", () => {
    expect(rangeDates("month", "2026-02-10")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(rangeDates("month", "2026-12-21")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });
});

describe("isOverdue", () => {
  const b = { id: 1, localDate: "2026-12-21", localEndTime: "14:45", paymentStatus: "unpaid" as const };
  it("flags unpaid cuts that are over", () => {
    expect(isOverdue(b, "2026-12-22", "09:00")).toBe(true);
    expect(isOverdue(b, "2026-12-21", "15:00")).toBe(true);
  });
  it("leaves cuts that haven't finished", () => {
    expect(isOverdue(b, "2026-12-21", "14:00")).toBe(false);
    expect(isOverdue({ ...b, paymentStatus: "paid" }, "2026-12-22", "09:00")).toBe(false);
  });
});

describe("buildInsights", () => {
  const bookings = [
    { id: 1, localDate: "2026-12-21", localStartTime: "10:00", localEndTime: "10:45", totalPrice: 40, paymentStatus: "paid" as const, paymentMethod: "cash_app" as const, amountPaid: 45 },
    { id: 2, localDate: "2026-12-21", localStartTime: "11:00", localEndTime: "11:45", totalPrice: 40, paymentStatus: "unpaid" as const },
    { id: 3, localDate: "2026-12-22", localStartTime: "12:00", localEndTime: "12:30", totalPrice: 20, paymentStatus: "no_show" as const },
    { id: 4, localDate: "2026-12-24", localStartTime: "15:00", localEndTime: "15:45", totalPrice: 40, paymentStatus: "unpaid" as const },
    { id: 5, localDate: "2026-12-29", localStartTime: "15:00", localEndTime: "15:45", totalPrice: 40, paymentStatus: "unpaid" as const },
  ];

  it("splits the week into paid, unpaid, no-show and coming up", () => {
    const s = buildInsights("week", bookings, "2026-12-23", "12:00");
    expect(s.buckets).toHaveLength(7);
    expect(s.buckets[0]).toMatchObject({ label: "Mon", paid: 1, unpaid: 1 });
    expect(s.buckets[1]).toMatchObject({ noShow: 1 });
    expect(s.buckets[3]).toMatchObject({ upcoming: 1 });
    expect(s).toMatchObject({ cuts: 2, paid: 1, unpaid: 1, noShows: 1, upcoming: 1, collected: 45, unpaidAmount: 40 });
    expect(s.byMethod.cash_app).toBe(45);
    expect(s.unpaidList.map((b) => b.id)).toEqual([2]);
  });

  it("buckets today by hour", () => {
    const s = buildInsights("today", bookings, "2026-12-21", "12:00");
    expect(s.buckets.find((b) => b.key === "10")).toMatchObject({ paid: 1 });
    expect(s.buckets.find((b) => b.key === "11")).toMatchObject({ unpaid: 1 });
  });

  it("covers every day of the month", () => {
    const s = buildInsights("month", bookings, "2026-12-21", "12:00");
    expect(s.buckets).toHaveLength(31);
    expect(s.cuts).toBe(2);
  });
});
