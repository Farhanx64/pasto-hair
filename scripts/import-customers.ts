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
import { calendarFetch } from "../src/lib/calendar";

const TITLE = "Pasto site import";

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
