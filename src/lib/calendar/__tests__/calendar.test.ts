import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Call = { url: string; init?: RequestInit };

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      return handler(url, init);
    }),
  );
  return calls;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const tokenResponse = () => json({ access_token: "tok", expires_in: 3600 });

async function load() {
  vi.resetModules();
  return import("../index");
}

beforeEach(() => {
  vi.stubEnv("GOOGLE_CALENDAR_ID", "cal@example.com");
  vi.stubEnv("GOOGLE_OAUTH_CLIENT_ID", "id");
  vi.stubEnv("GOOGLE_OAUTH_CLIENT_SECRET", "secret");
  vi.stubEnv("GOOGLE_OAUTH_REFRESH_TOKEN", "refresh");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getBusyBlocks", () => {
  it("returns busy blocks in NY local time", async () => {
    const calls = mockFetch((url) => {
      if (url.includes("oauth2")) return tokenResponse();
      return json({
        calendars: {
          "cal@example.com": {
            busy: [{ start: "2026-12-15T15:00:00Z", end: "2026-12-15T16:30:00Z" }],
          },
        },
      });
    });
    const { getBusyBlocks } = await load();

    const blocks = await getBusyBlocks("cal@example.com", "2026-12-15");

    expect(blocks).toEqual([{ start: "10:00", end: "11:30" }]);
    expect(calls[0].url).toBe("https://oauth2.googleapis.com/token");
    expect(String(calls[0].init?.body)).toContain("grant_type=refresh_token");
    expect(calls[1].url).toBe("https://www.googleapis.com/calendar/v3/freeBusy");
    expect(new Headers(calls[1].init?.headers).get("Authorization")).toBe("Bearer tok");
  });

  it("returns [] when the API fails", async () => {
    mockFetch((url) => (url.includes("oauth2") ? tokenResponse() : json({}, 500)));
    const { getBusyBlocks } = await load();
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await getBusyBlocks("cal@example.com", "2026-12-15")).toEqual([]);
  });

  it("returns [] without credentials", async () => {
    vi.stubEnv("GOOGLE_OAUTH_REFRESH_TOKEN", "");
    const calls = mockFetch(() => json({}));
    const { getBusyBlocks } = await load();

    expect(await getBusyBlocks("cal@example.com", "2026-12-15")).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe("createCalendarEvent", () => {
  it("invites the guest and tags the submission id", async () => {
    const calls = mockFetch((url) => (url.includes("oauth2") ? tokenResponse() : json({ id: "evt1" })));
    const { createCalendarEvent } = await load();

    const id = await createCalendarEvent({
      calendarId: "cal@example.com",
      startISO: "2026-12-15T15:00:00Z",
      endISO: "2026-12-15T16:00:00Z",
      guestEmail: "guest@example.com",
      submissionId: "sub-1",
      service: "Cut",
      phone: "555",
      addons: ["beard", "wash"],
    });

    expect(id).toBe("evt1");
    const call = calls[1];
    expect(call.url).toBe(
      "https://www.googleapis.com/calendar/v3/calendars/cal%40example.com/events?sendUpdates=all",
    );
    const body = JSON.parse(String(call.init?.body));
    expect(body.attendees).toEqual([{ email: "guest@example.com" }]);
    expect(body.extendedProperties.private).toEqual({
      submissionId: "sub-1",
      service: "Cut",
      phone: "555",
      addons: "beard,wash",
    });
  });
});

describe("deleteCalendarEvent", () => {
  it("treats an already deleted event as deleted", async () => {
    mockFetch((url) => (url.includes("oauth2") ? tokenResponse() : new Response("gone", { status: 410 })));
    const { deleteCalendarEvent } = await load();

    expect(await deleteCalendarEvent("cal@example.com", "evt1")).toBe(true);
  });

  it("handles the empty 204 reply", async () => {
    mockFetch((url) => (url.includes("oauth2") ? tokenResponse() : new Response(null, { status: 204 })));
    const { deleteCalendarEvent } = await load();

    expect(await deleteCalendarEvent("cal@example.com", "evt1")).toBe(true);
  });
});

describe("findEventBySubmissionId", () => {
  it("searches by the private submission id", async () => {
    const calls = mockFetch((url) =>
      url.includes("oauth2") ? tokenResponse() : json({ items: [{ id: "evt9" }] }),
    );
    const { findEventBySubmissionId } = await load();

    const found = await findEventBySubmissionId("cal@example.com", "sub-9", "2026-12-15");

    expect(found).toBeTruthy();
    const url = new URL(calls[1].url);
    expect(url.searchParams.get("privateExtendedProperty")).toBe("submissionId=sub-9");
    expect(url.searchParams.get("singleEvents")).toBe("true");
  });
});
