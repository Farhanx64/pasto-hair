/**
 * One-off import of past customers into the `customers` collection.
 *
 * The list is never committed (this repo is public). It is read from a
 * temporary all-day event titled "Pasto site import" on 2000-01-01 in the
 * booking calendar (GOOGLE_CALENDAR_ID), whose description is a JSON array of
 * [email, name, phone]. The event is deleted once the import succeeds.
 * Existing customers are kept; only their empty name or phone is filled in.
 */

import { getPayload } from "payload";
import config from "../payload.config";

const TITLE = "Pasto site import";
const API = "https://www.googleapis.com/calendar/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

// The site's calendar module is server-only, so this script signs in on its own
// with the same service account.
const b64url = (input: ArrayBuffer | string) =>
  Buffer.from(typeof input === "string" ? input : new Uint8Array(input)).toString("base64url");

async function accessToken(): Promise<string> {
  const pem = (process.env.GOOGLE_CALENDAR_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  const der = Buffer.from(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""), "base64");
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(
    JSON.stringify({
      iss: process.env.GOOGLE_CALENDAR_CLIENT_EMAIL,
      scope: "https://www.googleapis.com/auth/calendar",
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${b64url(sig)}`,
    }),
  });
  if (!res.ok) throw new Error(`Google token request failed: ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

let token = "";
async function calendarFetch<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  token ||= await accessToken();
  const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Google Calendar request failed: ${res.status}`);
  return res.status === 204 ? null : ((await res.json()) as T);
}

type Row = [string, string | null, string | null];

async function main() {
  const calendarId = process.env.GOOGLE_CALENDAR_ID ?? "";
  const base = `/calendars/${encodeURIComponent(calendarId)}/events`;
  const query = new URLSearchParams({
    timeMin: "1999-12-31T00:00:00Z",
    timeMax: "2000-01-03T00:00:00Z",
    singleEvents: "true",
    q: TITLE,
  });
  const found = await calendarFetch<{ items?: { id: string; summary?: string; description?: string }[] }>(
    `${base}?${query}`,
  );
  const events = (found?.items ?? []).filter((e) => e.summary === TITLE);
  if (events.length === 0) {
    console.log("No import event found. Nothing to do.");
    process.exit(0);
  }

  const rows: Row[] = events.flatMap((e) => JSON.parse(e.description ?? "[]") as Row[]);
  const payload = await getPayload({ config });
  let created = 0;
  let updated = 0;

  for (const [rawEmail, name, phone] of rows) {
    const email = rawEmail.trim().toLowerCase();
    if (!email.includes("@")) continue;
    const existing = await payload.find({
      collection: "customers",
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    });
    const doc = existing.docs[0];
    if (!doc) {
      await payload.create({
        collection: "customers",
        data: { email, name: name || undefined, phone: phone || undefined },
        overrideAccess: true,
      });
      created++;
      continue;
    }
    const patch: { name?: string; phone?: string } = {};
    if (!doc.name && name) patch.name = name;
    if (!doc.phone && phone) patch.phone = phone;
    if (Object.keys(patch).length) {
      await payload.update({ collection: "customers", id: doc.id, data: patch, overrideAccess: true });
      updated++;
    }
  }

  for (const e of events) {
    await calendarFetch(`${base}/${encodeURIComponent(e.id)}?sendUpdates=none`, { method: "DELETE" });
  }
  console.log(`Import done: ${rows.length} rows, ${created} created, ${updated} updated. Import event removed.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Import failed:", err instanceof Error ? err.message : "unknown error");
  process.exit(1);
});
