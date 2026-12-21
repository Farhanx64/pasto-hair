import { describe, expect, it } from "vitest";
import { isIsoDate, shiftDate, summarizeDay, todayInShop } from "../summary";

describe("summarizeDay", () => {
  it("splits collected money by method and counts what is still unpaid", () => {
    const s = summarizeDay([
      { totalPrice: 30, paymentStatus: "paid", paymentMethod: "cash" },
      { totalPrice: 40.5, paymentStatus: "paid", paymentMethod: "apple_pay", amountPaid: 45 },
      { totalPrice: 20, paymentStatus: "unpaid" },
      { totalPrice: 25 },
      { totalPrice: 30, paymentStatus: "no_show" },
    ]);
    expect(s).toEqual({
      appointments: 5,
      expected: 115.5,
      collected: 75,
      byMethod: { cash: 30, cash_app: 0, apple_pay: 45, other: 0 },
      unpaid: 2,
      unpaidAmount: 45,
      noShows: 1,
    });
  });

  it("counts a paid booking with no method as other", () => {
    expect(summarizeDay([{ totalPrice: 10, paymentStatus: "paid" }]).byMethod.other).toBe(10);
  });
});

describe("dates", () => {
  it("uses the shop's day, not UTC", () => {
    expect(todayInShop(new Date("2026-12-15T03:00:00Z"))).toBe("2026-12-14");
  });
  it("moves across month ends", () => {
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("accepts only YYYY-MM-DD", () => {
    expect(isIsoDate("2026-12-14")).toBe(true);
    expect(isIsoDate("2026-13-40")).toBe(false);
    expect(isIsoDate("12/14/2026")).toBe(false);
  });
});
