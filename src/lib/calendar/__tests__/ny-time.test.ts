import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { nyLocalToISO } from "../index";

describe("nyLocalToISO", () => {
  it("maps midnight to the same NY day", () => {
    expect(nyLocalToISO("2026-12-15", "00:00")).toBe("2026-12-15T05:00:00.000Z");
  });

  it("handles winter and summer offsets", () => {
    expect(nyLocalToISO("2026-12-15", "10:00")).toBe("2026-12-15T15:00:00.000Z");
    expect(nyLocalToISO("2026-07-15", "10:00")).toBe("2026-07-15T14:00:00.000Z");
    expect(nyLocalToISO("2026-07-15", "23:59")).toBe("2026-07-16T03:59:00.000Z");
  });

  it("handles the days the clocks change", () => {
    expect(nyLocalToISO("2026-03-08", "00:00")).toBe("2026-03-08T05:00:00.000Z");
    expect(nyLocalToISO("2026-03-08", "12:00")).toBe("2026-03-08T16:00:00.000Z");
    expect(nyLocalToISO("2026-11-01", "12:00")).toBe("2026-11-01T17:00:00.000Z");
  });
});
