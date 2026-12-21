/**
 * Google Calendar integration — server-only module.
 * Never import this from client components or pages marked "use client".
 *
 * Talks to the Calendar REST API with fetch (googleapis doesn't run on Workers).
 *
 * Credentials are read from env vars:
 *   GOOGLE_CALENDAR_ID
 *   GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN (preferred)
 *   GOOGLE_CALENDAR_CLIENT_EMAIL, GOOGLE_CALENDAR_PRIVATE_KEY (service account fallback)
 *
 * When any credential is missing, getBusyBlocks returns [] and
 * findEventBySubmissionId returns null. createCalendarEvent throws
 * "Google Calendar is not configured" so the caller can decide whether
 * to treat that as fatal or non-fatal.
 */

import "server-only";

import type { BusyBlock } from "../booking/types";
import { addDays } from "../booking/slots";

const TIMEZONE = "America/New_York";
const API = "https://www.googleapis.com/calendar/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/calendar";

function hasOAuthCreds(): boolean {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
      process.env.GOOGLE_OAUTH_REFRESH_TOKEN,
  );
}

function hasServiceAccountCreds(): boolean {
  return Boolean(
    process.env.GOOGLE_CALENDAR_CLIENT_EMAIL &&
      process.env.GOOGLE_CALENDAR_PRIVATE_KEY,
  );
}

function isConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CALENDAR_ID &&
      (hasOAuthCreds() || hasServiceAccountCreds()),
  );
}

export class CalendarApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null;

function base64url(input: ArrayBuffer | string): string {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function serviceAccountAssertion(): Promise<string> {
  const clientEmail = process.env.GOOGLE_CALENDAR_CLIENT_EMAIL ?? "";
  const pem = (process.env.GOOGLE_CALENDAR_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  const der = Uint8Array.from(
    atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({ iss: clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }),
  );
  const unsigned = `${header}.${claims}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64url(sig)}`;
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  // Prefer OAuth2 user delegation: it acts as the calendar owner, so it can
  // invite attendees. A service account on a personal Gmail calendar cannot
  // invite attendees (that needs Google Workspace Domain-Wide Delegation) and
  // returns 403 on events.insert with attendees.
  const body = hasOAuthCreds()
    ? new URLSearchParams({
        grant_type: "refresh_token",
        client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
        client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
        refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN ?? "",
      })
    : new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: await serviceAccountAssertion(),
      });

  const res = await fetch(TOKEN_URL, { method: "POST", body });
  if (!res.ok) {
    throw new CalendarApiError(`Google token request failed: ${res.status}`, res.status);
  }
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

async function calendarFetch<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  const token = await getAccessToken();
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new CalendarApiError(`Google Calendar ${path} failed: ${res.status} ${await res.text()}`, res.status);
  }
  if (res.status === 204) return null;
  return (await res.json()) as T;
}

const cal = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId)}`;

/**
 * Convert a NY local date + time string to a UTC ISO 8601 string.
 *
 * Reads NY's UTC offset at the target moment (EST -5 or EDT -4) and applies
 * it. The earlier version compared clock times only, so for local times
 * before about 5 AM it landed a whole day early; a day's "00:00" became the
 * previous midnight, and the calendar lookup pulled in yesterday's events.
 */
function nyOffsetMs(at: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wallAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return wallAsUtc - Math.floor(at / 1000) * 1000;
}

export function nyLocalToISO(localDate: string, localTime: string): string {
  const wall = Date.parse(`${localDate}T${localTime}:00.000Z`);
  let result = wall - nyOffsetMs(wall);
  result = wall - nyOffsetMs(result);
  return new Date(result).toISOString();
}

/**
 * Build { startISO, endISO } UTC strings from NY local date + times.
 */
export function buildEventTimes(
  localDate: string,
  localStartTime: string,
  localEndTime: string,
): { startISO: string; endISO: string } {
  return {
    startISO: nyLocalToISO(localDate, localStartTime),
    endISO: nyLocalToISO(localDate, localEndTime),
  };
}

/**
 * Convert an ISO timestamp string to "HH:MM" in America/New_York local time.
 */
function isoToNYTime(isoStr: string): string {
  const date = new Date(isoStr);
  // Some ICU builds print midnight as "24:00" with hour12:false.
  return date
    .toLocaleTimeString("en-US", {
      timeZone: TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    .replace(/^24:/, "00:");
}

/**
 * Get all busy blocks for a given calendar on a given date.
 * Returns an array of { start, end } in "HH:MM" America/New_York local time.
 * Returns [] if Google Calendar is not configured or on any error.
 */
export async function getBusyBlocks(
  calendarId: string,
  dateStr: string,
): Promise<BusyBlock[]> {
  if (!isConfigured()) {
    return [];
  }

  try {
    // Build full-day window boundaries in NY local time, converted to UTC
    const timeMin = nyLocalToISO(dateStr, "00:00");
    const timeMax = nyLocalToISO(dateStr, "23:59");

    const response = await calendarFetch<{
      calendars?: Record<string, { busy?: { start?: string; end?: string }[] }>;
    }>("/freeBusy", {
      method: "POST",
      body: JSON.stringify({
        timeMin,
        timeMax,
        timeZone: TIMEZONE,
        items: [{ id: calendarId }],
      }),
    });

    const busyIntervals = response?.calendars?.[calendarId]?.busy ?? [];

    // An event running past midnight either way is cut to this day, so a
    // late event can't come back as a block that starts after it ends.
    const dayStart = Date.parse(timeMin);
    const dayEnd = Date.parse(nyLocalToISO(addDays(dateStr, 1), "00:00"));
    const blocks: BusyBlock[] = busyIntervals
      .filter((interval) => interval.start && interval.end)
      .map((interval) => {
        const start = Date.parse(interval.start as string);
        const end = Date.parse(interval.end as string);
        return {
          start: start <= dayStart ? "00:00" : isoToNYTime(interval.start as string),
          end: end >= dayEnd ? "24:00" : isoToNYTime(interval.end as string),
        };
      });

    return blocks;
  } catch (err) {
    console.error("[calendar] getBusyBlocks error (returning empty):", err);
    return [];
  }
}

export interface CreateEventInput {
  calendarId: string;
  title?: string;
  description?: string;
  startISO: string;
  endISO: string;
  guestEmail?: string;
  submissionId: string;
  service: string;
  phone: string;
  addons: string[];
}

/**
 * Create a Google Calendar event for a booking.
 * Throws "Google Calendar is not configured" if credentials are missing.
 * Returns the created event ID.
 */
export async function createCalendarEvent(
  input: CreateEventInput,
): Promise<string> {
  if (!isConfigured()) {
    throw new Error("Google Calendar is not configured");
  }

  const {
    calendarId,
    title,
    description,
    startISO,
    endISO,
    guestEmail,
    submissionId,
    service,
    phone,
    addons,
  } = input;

  // A service account on a personal Gmail calendar gets 403 when it adds
  // attendees, so only invite the guest under OAuth. They still get the email.
  const invite = Boolean(guestEmail) && hasOAuthCreds();
  const insert = (withGuest: boolean) => {
    const attendees = withGuest ? [{ email: guestEmail! }] : undefined;
    const sendUpdates = withGuest ? "all" : "none";
    return calendarFetch<{ id?: string }>(
      `${cal(calendarId)}/events?sendUpdates=${sendUpdates}`,
      {
        method: "POST",
        body: JSON.stringify({
        summary: title ?? `Booking — ${service}`,
        description: description ?? "",
        start: {
          dateTime: startISO,
          timeZone: TIMEZONE,
        },
        end: {
          dateTime: endISO,
          timeZone: TIMEZONE,
        },
        attendees,
        extendedProperties: {
          private: {
            submissionId,
            service,
            phone,
            addons: addons.join(","),
          },
        },
        }),
      },
    );
  };

  let response: { id?: string } | null;
  try {
    response = await insert(invite);
  } catch (err) {
    if (!(invite && err instanceof CalendarApiError && err.status === 403)) throw err;
    console.error("[calendar] Inviting the guest was refused; creating the event without them:", err);
    response = await insert(false);
  }

  const eventId = response?.id;
  if (!eventId) {
    throw new Error("Calendar event created but no ID returned");
  }

  return eventId;
}

/**
 * Delete a calendar event.
 *
 * This is what actually frees the slot: availability is derived from the
 * calendar's freebusy, never from the bookings table, so a booking marked
 * cancelled while its event survives leaves the slot blocked forever.
 *
 * Returns true if the event is gone (including when it was already gone —
 * Google answers 404/410 for an event deleted twice, which is success for our
 * purposes). Returns false only when the calendar is unconfigured.
 * Throws on real API failures so the caller can refuse to mark it cancelled.
 */
export async function deleteCalendarEvent(
  calendarId: string,
  eventId: string,
  { notifyGuests = true }: { notifyGuests?: boolean } = {},
): Promise<boolean> {
  if (!isConfigured()) {
    return false;
  }

  try {
    await calendarFetch(
      `${cal(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=${notifyGuests ? "all" : "none"}`,
      { method: "DELETE" },
    );
    return true;
  } catch (err: unknown) {
    const status = err instanceof CalendarApiError ? err.status : undefined;
    // Already deleted — idempotent, treat as success.
    if (status === 404 || status === 410) {
      return true;
    }
    throw err;
  }
}

/**
 * Search for an existing calendar event that has the given submissionId
 * in its extendedProperties.private.submissionId tag.
 * Searches a ±24h window around the given date.
 * Returns the eventId string or null if not found.
 */
export async function findEventBySubmissionId(
  calendarId: string,
  submissionId: string,
  dateStr: string,
): Promise<string | null> {
  if (!isConfigured()) {
    return null;
  }

  try {
    // Search ±24 hours around the date
    const centerDate = new Date(`${dateStr}T12:00:00Z`);
    const timeMin = new Date(centerDate.getTime() - 24 * 60 * 60 * 1000);
    const timeMax = new Date(centerDate.getTime() + 24 * 60 * 60 * 1000);

    const params = new URLSearchParams({
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      privateExtendedProperty: `submissionId=${submissionId}`,
      singleEvents: "true",
    });
    const listResponse = await calendarFetch<{ items?: { id?: string }[] }>(
      `${cal(calendarId)}/events?${params.toString()}`,
    );

    const events = listResponse?.items ?? [];
    if (events.length > 0 && events[0]?.id) {
      return events[0].id;
    }

    return null;
  } catch (err) {
    console.error("[calendar] findEventBySubmissionId error:", err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Legacy interface kept for backward compatibility with app/api/book/route.ts
// ---------------------------------------------------------------------------

export interface CalendarEventInput {
  calendarId: string;
  dateStr: string;          // "YYYY-MM-DD"
  startTime: string;        // "HH:MM" NY local
  endTime: string;          // "HH:MM" NY local
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  serviceName: string;
  addonNames: string[];
  totalPrice: number;
  submissionId: string;
  notes?: string;
}

/**
 * Convenience wrapper used by app/api/book/route.ts.
 * Converts legacy CalendarEventInput → CreateEventInput and delegates.
 */
export async function createCalendarEventFromLegacy(
  input: CalendarEventInput,
): Promise<string> {
  const {
    calendarId,
    dateStr,
    startTime,
    endTime,
    customerName,
    customerEmail,
    customerPhone,
    serviceName,
    addonNames,
    totalPrice,
    submissionId,
    notes,
  } = input;

  const { startISO, endISO } = buildEventTimes(dateStr, startTime, endTime);

  const addonText =
    addonNames.length > 0 ? `\nAdd-ons: ${addonNames.join(", ")}` : "";
  const notesText = notes ? `\nNotes: ${notes}` : "";

  const description = [
    `Service: ${serviceName}${addonText}`,
    `Total: $${totalPrice}`,
    `Phone: ${customerPhone}`,
    customerEmail ? `Email: ${customerEmail}` : "",
    `Submission ID: ${submissionId}`,
    notesText,
  ]
    .filter(Boolean)
    .join("\n");

  return createCalendarEvent({
    calendarId,
    title: `Haircut — ${customerName}`,
    description,
    startISO,
    endISO,
    guestEmail: customerEmail || undefined,
    submissionId,
    service: serviceName,
    phone: customerPhone,
    addons: addonNames,
  });
}

/**
 * Read access check for /healthz: "ok <tag>", "not-configured", or "error <status> <tag>".
 * Carries no message text, since /healthz is public.
 */
export async function checkCalendarAccess(): Promise<string> {
  if (!isConfigured()) return "not-configured";
  const id = process.env.GOOGLE_CALENDAR_ID ?? "";
  // A short hash lets the owner confirm which calendar this is without exposing its ID.
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)));
  const tag = Array.from(digest.slice(0, 4), (b) => b.toString(16).padStart(2, "0")).join("");
  try {
    await calendarFetch(`${cal(id)}/events?maxResults=1`);
    return `ok ${tag}`;
  } catch (err) {
    console.error("[calendar] Access check failed:", err);
    return `error ${err instanceof CalendarApiError ? err.status : "unknown"} ${tag}`;
  }
}
