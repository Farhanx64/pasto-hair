import type { BasePayload } from "payload";

import type { BusyBlock } from "./types";

// The booking form sends add-ons as repeated params (addonIds=a&addonIds=b);
// older callers sent one comma-separated value. Reading only the first value
// undercounted the appointment's length, so open times were listed that the
// booking step then refused.
export function parseAddonIds(params: URLSearchParams): string[] {
  const ids = params
    .getAll("addonIds")
    .flatMap((value) => value.split(","))
    .map((id) => id.trim())
    .filter(Boolean);
  return Array.from(new Set(ids));
}

const RECENT_MS = 15 * 60_000;

// Google Calendar can take a moment to show an event that was just created, so
// a booking made seconds ago could be offered again. Bookings saved in the last
// few minutes count as busy too. Older ones are left to the calendar, which the
// owner may have edited since.
export async function recentBookingBlocks(
  payload: BasePayload,
  dateStr: string,
  now: Date,
): Promise<BusyBlock[]> {
  const result = await payload.find({
    collection: "bookings",
    where: {
      and: [
        { localDate: { equals: dateStr } },
        { status: { in: ["pending", "confirmed"] } },
        { createdAt: { greater_than: new Date(now.getTime() - RECENT_MS).toISOString() } },
      ],
    },
    depth: 0,
    limit: 100,
    pagination: false,
    select: { localStartTime: true, localEndTime: true },
  });
  return result.docs
    .filter((b) => b.localStartTime && b.localEndTime)
    .map((b) => ({ start: b.localStartTime as string, end: b.localEndTime as string }));
}
