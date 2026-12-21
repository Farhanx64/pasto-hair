import { randomUUID } from "crypto";

import config from "@payload-config";
import { getPayload } from "payload";
import { after } from "next/server";

import { minutesToTime, timeToMinutes } from "@/src/lib/booking/slots";
import {
  calculatePrice,
  eveningTiersForDate,
  normalizeEveningTiers,
  normalizeWeekendSurcharge,
} from "@/src/lib/booking/pricing";
import { addonAllowedFor } from "@/src/lib/booking/addons";
import { isValidEmail } from "@/src/lib/booking/validation";
import { createCalendarEventFromLegacy, deleteCalendarEvent } from "@/src/lib/calendar/index";
import { sendConfirmationEmail } from "@/src/lib/notifications/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function POST(req: Request) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: req.headers });
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const name = text(body?.name);
  const phone = text(body?.phone);
  const email = text(body?.email);
  const notes = text(body?.notes);
  const serviceId = text(body?.serviceId);
  const localDate = text(body?.date);
  const localStartTime = text(body?.time);
  const addonIds = Array.isArray(body?.addonIds)
    ? body.addonIds.filter((id): id is string => typeof id === "string")
    : [];

  if (!name) return Response.json({ error: "Add their name." }, { status: 400 });
  if (!phone) return Response.json({ error: "Add their phone number." }, { status: 400 });
  if (email && !isValidEmail(email)) return Response.json({ error: "That email doesn't look right." }, { status: 400 });
  if (!serviceId) return Response.json({ error: "Pick a service." }, { status: 400 });
  if (!DATE_RE.test(localDate) || !TIME_RE.test(localStartTime)) {
    return Response.json({ error: "Pick a date and time." }, { status: 400 });
  }

  const service = await payload.findByID({ collection: "services", id: serviceId }).catch(() => null);
  if (!service) return Response.json({ error: "Pick a service." }, { status: 400 });

  const addons: { id: string; name: string; price: number; durationMinutes: number }[] = [];
  for (const id of addonIds) {
    const addon = await payload.findByID({ collection: "addons", id }).catch(() => null);
    if (!addon || !addonAllowedFor(addon, service.id)) {
      return Response.json({ error: "One of those add-ons isn't offered with this service." }, { status: 400 });
    }
    addons.push({ id: addon.id, name: addon.name, price: addon.price, durationMinutes: addon.durationMinutes });
  }

  const duration = service.durationMinutes + addons.reduce((sum, a) => sum + a.durationMinutes, 0);
  const endMinutes = timeToMinutes(localStartTime) + duration;
  if (endMinutes > 24 * 60) {
    return Response.json({ error: "That runs past midnight. Pick an earlier time." }, { status: 400 });
  }
  const localEndTime = minutesToTime(endMinutes);

  const settings = await payload.findGlobal({ slug: "booking-settings" });
  const price = calculatePrice(
    { id: service.id, price: service.price, durationMinutes: service.durationMinutes },
    addons.map((a) => ({ id: a.id, price: a.price, durationMinutes: a.durationMinutes })),
    localStartTime,
    {
      enabled: settings.multiServiceDiscountEnabled ?? true,
      tier2Percent: settings.discountTier2Percent ?? 10,
      tier3Percent: settings.discountTier3Percent ?? 15,
    },
    eveningTiersForDate(
      normalizeEveningTiers(settings.eveningSurchargeTiers),
      localDate,
      normalizeWeekendSurcharge(settings.weekendSurchargeDays, settings.weekendSurchargeMultiplier),
    ),
  );

  const submissionId = `desk-${randomUUID()}`;
  const cancelToken = randomUUID();
  const calendarId = process.env.GOOGLE_CALENDAR_ID ?? "";

  let calendarEventId: string | undefined;
  try {
    calendarEventId = await createCalendarEventFromLegacy({
      calendarId,
      dateStr: localDate,
      startTime: localStartTime,
      endTime: localEndTime,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      serviceName: service.name,
      addonNames: addons.map((a) => a.name),
      totalPrice: price.total,
      submissionId,
      notes: notes || undefined,
    });
  } catch (err) {
    if (!(err instanceof Error && err.message === "Google Calendar is not configured")) {
      console.error("[desk] Calendar event creation failed:", err);
      return Response.json({ error: "Couldn't add it to your calendar. Try again." }, { status: 503 });
    }
  }

  const booking = await payload.create({
    collection: "bookings",
    data: {
      submissionId,
      cancelToken,
      status: "confirmed",
      customerName: name,
      customerEmail: email || null,
      customerPhone: phone,
      service: service.id,
      addons: addons.map((a) => ({ addon: a.id })),
      notes: notes || null,
      localDate,
      localStartTime,
      localEndTime,
      timeZone: "America/New_York",
      totalPrice: price.total,
      discountPercent: price.discountPercent,
      discountAmount: price.discountAmount,
      eveningSurcharge: price.hasEveningSurcharge,
      calendarEventId: calendarEventId ?? null,
    },
    user,
    overrideAccess: false,
    depth: 0,
  });

  if (email) {
    const business = await payload.findGlobal({ slug: "business-settings" });
    after(() =>
      sendConfirmationEmail({
        customerName: name,
        customerEmail: email,
        customerPhone: phone,
        service: service.name,
        serviceId: service.id,
        addons: addons.map((a) => a.name),
        addonIds: addons.map((a) => a.id),
        localDate,
        localStartTime,
        localEndTime,
        timeZone: "America/New_York",
        totalPrice: price.total,
        hasEveningSurcharge: price.hasEveningSurcharge,
        eveningSurchargeAmount: price.eveningSurcharge,
        eveningSurchargeStart: price.eveningSurchargeStart ?? undefined,
        notes: notes || undefined,
        calendarEventId,
        cancelToken,
        business: {
          name: business.businessName ?? undefined,
          address: business.address ?? undefined,
          phone: business.phone ?? undefined,
          email: business.email ?? undefined,
        },
      }).catch((err) => console.error("[desk] Confirmation email failed (non-fatal):", err)),
    );
  }

  return Response.json({ id: booking.id });
}

export async function DELETE(req: Request) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: req.headers });
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = body?.id;
  if (typeof id !== "string" && typeof id !== "number") {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  const booking = await payload
    .findByID({ collection: "bookings", id, depth: 0, user, overrideAccess: false })
    .catch(() => null);
  if (!booking) return Response.json({ error: "Not found." }, { status: 404 });

  if (booking.calendarEventId) {
    try {
      await deleteCalendarEvent(process.env.GOOGLE_CALENDAR_ID ?? "", booking.calendarEventId, {
        notifyGuests: false,
      });
    } catch (err) {
      console.error("[desk] Calendar event deletion failed:", err);
      return Response.json({ error: "Couldn't remove it from your calendar. Try again." }, { status: 503 });
    }
  }

  await payload.update({
    collection: "bookings",
    id,
    data: { status: "cancelled" },
    user,
    overrideAccess: false,
    depth: 0,
  });

  return Response.json({ ok: true });
}
