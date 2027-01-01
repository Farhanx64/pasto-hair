import { randomUUID } from "crypto";

import config from "@payload-config";
import { getPayload } from "payload";

import type { WeeklyAvailability, BookingRequest, AppliedPromo } from "@/src/lib/booking/types";
import { generateSlots } from "@/src/lib/booking/slots";
import { timeToMinutes, minutesToTime } from "@/src/lib/booking/slots";
import {
  calculatePrice,
  eveningTiersForDate,
  normalizeEveningTiers,
  normalizeWeekendSurcharge,
} from "@/src/lib/booking/pricing";
import { getBusyBlocks, createCalendarEventFromLegacy, findEventBySubmissionId } from "@/src/lib/calendar/index";
import { sendConfirmationEmail, sendOwnerNotification } from "@/src/lib/notifications/index";
import { checkRateLimit, getClientIp } from "@/src/lib/booking/rate-limit";
import { hasAcceptedTerms, isValidEmail } from "@/src/lib/booking/validation";
import { checkPromoCode, normalizePromoCode } from "@/src/lib/booking/promo";
import { claimPromoUse, releasePromoUse } from "@/src/lib/booking/promo-usage";
import { addonAllowedFor } from "@/src/lib/booking/addons";
import { lostSlotRace, recentBookingBlocks } from "@/src/lib/booking/request";
import { sharedLimitAllows, tooMany } from "@/src/lib/security/shared-limit";
import { after } from "next/server";

// Public booking submission endpoint.
//
// This lives at /api/book, NOT /api/bookings. Route groups don't affect URLs, so
// `app/api/bookings/route.ts` would sit on the same path as Payload's REST
// endpoint for the `bookings` collection (served by `app/(payload)/api/[...slug]`),
// and Next prefers the static segment over the catch-all. That shadowed the whole
// collection: every non-POST verb returned 405, so the admin panel could not
// delete or edit a booking. Do not rename this back to `bookings`.

// Node.js runtime (never edge). On Cloudflare this runs under nodejs_compat.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

// Booking is unauthenticated and financially/operationally consequential (see
// pasto-hair Security Audit finding #1: a script can otherwise walk every
// enabled weekday and book out every slot). Keyed on IP first — cheapest
// check, blocks a naive script before it can even reach validation — and
// again on email once we have one, since a script rotating IPs but reusing
// a fake sender still gets capped.
const IP_LIMIT_MAX = 8;
const IP_LIMIT_WINDOW_MS = 10 * 60_000; // 10 min
const EMAIL_LIMIT_MAX = 5;
const EMAIL_LIMIT_WINDOW_MS = 60 * 60_000; // 1 hr

// Oversized fields used to reach the calendar and database and fail there with
// a 500. Anything past these is refused up front.
const MAX_BODY_BYTES = 16_000;
const MAX_LEN = { name: 100, email: 254, phone: 40, notes: 1000, submissionId: 100, promoCode: 40 };
const MAX_ADDONS = 20;

function tooLong(field: string): Response {
  return Response.json({ success: false, message: `${field} is too long` }, { status: 400 });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimit = checkRateLimit(`ip:${ip}`, IP_LIMIT_MAX, IP_LIMIT_WINDOW_MS);
  if (!ipLimit.allowed) {
    return Response.json(
      { success: false, message: "Too many booking attempts. Please try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
    );
  }

  if (!(await sharedLimitAllows(`book:${ip}`))) {
    return tooMany("Too many booking attempts. Please try again in a few minutes.");
  }

  let body: BookingRequest;

  // 1. Parse request body
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      return Response.json({ success: false, message: "Request is too large" }, { status: 413 });
    }
    body = JSON.parse(raw) as BookingRequest;
    if (!body || typeof body !== "object") throw new Error("not an object");
  } catch {
    return Response.json(
      { success: false, message: "Invalid JSON body" },
      { status: 400 },
    );
  }

  // 2. Validate required fields
  const { name, email, phone, serviceId, addonIds, notes, localDate, localStartTime, submissionId, acceptedTerms, promoCode } = body;

  if (!name || typeof name !== "string" || !name.trim()) {
    return Response.json({ success: false, message: "name is required" }, { status: 400 });
  }
  if (!email || typeof email !== "string" || !isValidEmail(email)) {
    return Response.json({ success: false, message: "A valid email address is required" }, { status: 400 });
  }
  if (!phone || typeof phone !== "string" || !phone.trim()) {
    return Response.json({ success: false, message: "phone is required" }, { status: 400 });
  }
  if (!serviceId || typeof serviceId !== "string") {
    return Response.json({ success: false, message: "serviceId is required" }, { status: 400 });
  }
  if (!localDate || !DATE_RE.test(localDate)) {
    return Response.json({ success: false, message: "localDate must be in YYYY-MM-DD format" }, { status: 400 });
  }
  if (!localStartTime || !TIME_RE.test(localStartTime)) {
    return Response.json({ success: false, message: "localStartTime must be in HH:MM format" }, { status: 400 });
  }
  if (!submissionId || typeof submissionId !== "string" || !submissionId.trim()) {
    return Response.json({ success: false, message: "submissionId is required" }, { status: 400 });
  }
  if (name.length > MAX_LEN.name) return tooLong("name");
  if (email.length > MAX_LEN.email) return tooLong("email");
  if (phone.length > MAX_LEN.phone) return tooLong("phone");
  if (submissionId.length > MAX_LEN.submissionId) return tooLong("submissionId");
  if (notes !== undefined && notes !== null && (typeof notes !== "string" || notes.length > MAX_LEN.notes)) {
    return Response.json(
      { success: false, message: `notes must be text up to ${MAX_LEN.notes} characters` },
      { status: 400 },
    );
  }
  if (promoCode !== undefined && promoCode !== null && (typeof promoCode !== "string" || promoCode.length > MAX_LEN.promoCode)) {
    return Response.json({ success: false, message: "promoCode is invalid" }, { status: 400 });
  }
  if (addonIds !== undefined && (!Array.isArray(addonIds) || addonIds.length > MAX_ADDONS)) {
    return Response.json({ success: false, message: "addonIds is invalid" }, { status: 400 });
  }
  if (!hasAcceptedTerms(acceptedTerms)) {
    return Response.json(
      { success: false, message: "Please agree to the Terms of Service to book your appointment." },
      { status: 400 },
    );
  }

  const emailLimit = checkRateLimit(`email:${email.toLowerCase()}`, EMAIL_LIMIT_MAX, EMAIL_LIMIT_WINDOW_MS);
  if (!emailLimit.allowed) {
    return Response.json(
      { success: false, message: "Too many booking attempts for this email. Please try again later." },
      { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } },
    );
  }

  const normalizedAddonIds: string[] = Array.isArray(addonIds)
    ? Array.from(new Set(addonIds.filter((id): id is string => typeof id === "string")))
    : [];

  try {
    const payload = await getPayload({ config });

    // 3. Fetch service (must be active)
    let service;
    try {
      service = await payload.findByID({ collection: "services", id: serviceId });
    } catch {
      return Response.json({ success: false, message: "Service not found" }, { status: 400 });
    }

    if (!service.active) {
      return Response.json({ success: false, message: "Service is not available" }, { status: 400 });
    }

    // 4. Fetch addons (must all be active)
    const addons: { id: string; name: string; price: number; durationMinutes: number }[] = [];
    for (const addonId of normalizedAddonIds) {
      let addon;
      try {
        addon = await payload.findByID({ collection: "addons", id: addonId });
      } catch {
        return Response.json({ success: false, message: `Addon not found: ${addonId}` }, { status: 400 });
      }
      if (!addon.active || !addonAllowedFor(addon, service.id)) {
        return Response.json({ success: false, message: `Addon is not available: ${addonId}` }, { status: 400 });
      }
      addons.push({
        id: addon.id,
        name: addon.name,
        price: addon.price,
        durationMinutes: addon.durationMinutes,
      });
    }

    // 5. Fetch availability rules and blocked dates
    const rulesResult = await payload.find({
      collection: "availability-rules",
      limit: 100,
      pagination: false,
    });

    const blockedResult = await payload.find({
      collection: "blocked-dates",
      limit: 1000,
      pagination: false,
    });

    // 6. Fetch BookingSettings global
    const bookingSettings = await payload.findGlobal({ slug: "booking-settings" });
    const failBehavior = bookingSettings.failBehavior ?? "closed";

    // BusinessSettings supplies the address/phone the confirmation email needs —
    // a confirmation you can't navigate from isn't much of a confirmation.
    const businessSettings = await payload.findGlobal({ slug: "business-settings" });

    // Build WeeklyAvailability from rules
    const defaultDay = { enabled: false, shifts: [] };
    const weeklyAvailability: WeeklyAvailability = {
      sunday: { ...defaultDay },
      monday: { ...defaultDay },
      tuesday: { ...defaultDay },
      wednesday: { ...defaultDay },
      thursday: { ...defaultDay },
      friday: { ...defaultDay },
      saturday: { ...defaultDay },
    };

    for (const rule of rulesResult.docs) {
      const day = rule.day as keyof WeeklyAvailability;
      weeklyAvailability[day] = {
        enabled: rule.enabled ?? false,
        shifts: (rule.shifts ?? []).map((s) => ({
          start: s.start ?? "09:00",
          end: s.end ?? "17:00",
        })),
      };
    }

    const blockedDates = blockedResult.docs.map((d) => d.date);

    // 7. Check submissionId idempotency
    const existingResult = await payload.find({
      collection: "bookings",
      where: { submissionId: { equals: submissionId } },
      limit: 1,
    });

    if (existingResult.docs.length > 0) {
      const existing = existingResult.docs[0];
      return Response.json({
        success: true,
        message: "Already booked",
        eventId: existing.calendarEventId ?? undefined,
      });
    }

    // 8. Server-side slot revalidation
    const addonDuration = addons.reduce((sum, a) => sum + a.durationMinutes, 0);
    const totalDurationMinutes = service.durationMinutes + addonDuration;

    const calendarId = process.env.GOOGLE_CALENDAR_ID ?? "";
    let busyBlocks: { start: string; end: string }[] = [];

    try {
      busyBlocks = await getBusyBlocks(calendarId, localDate);
    } catch (err) {
      console.error("[bookings] Calendar fetch failed:", err);
      if (failBehavior === "closed") {
        return Response.json(
          { success: false, message: "Availability could not be confirmed. Please try again later." },
          { status: 503 },
        );
      }
      // failBehavior === "open": proceed with empty busy blocks
    }

    const now = new Date();
    busyBlocks = busyBlocks.concat(await recentBookingBlocks(payload, localDate, now));

    const validSlots = generateSlots({
      dateStr: localDate,
      totalDurationMinutes,
      weeklyAvailability,
      blockedDates,
      busyBlocks,
      now,
      minLeadTimeMinutes: bookingSettings.minLeadTimeMinutes ?? 0,
      maxBookingWindowDays: bookingSettings.maxBookingWindowDays ?? undefined,
    });

    if (!validSlots.includes(localStartTime)) {
      return Response.json(
        { success: false, message: "The requested time slot is no longer available" },
        { status: 400 },
      );
    }

    // 9. Calculate end time
    const startMinutes = timeToMinutes(localStartTime);
    const endMinutes = startMinutes + totalDurationMinutes;
    const localEndTime = minutesToTime(endMinutes);

    // 10. Calculate price
    // Re-check the promo code first, if one was applied. The form checked it via
    // /api/promo, but it may have expired or hit its limit since. Reject rather
    // than quietly booking at a higher price than the customer was shown.
    const normalizedPromoCode = normalizePromoCode(promoCode);
    let promo: AppliedPromo | null = null;
    let promoDocId: number | string | null = null;
    if (normalizedPromoCode) {
      const promoResult = await payload.find({
        collection: "promo-codes",
        where: { code: { equals: normalizedPromoCode } },
        limit: 1,
      });
      const promoDoc = promoResult.docs[0];
      const check = checkPromoCode(promoDoc, new Date());
      if (!check.valid) {
        return Response.json(
          {
            success: false,
            promoInvalid: true,
            message: `${check.message} Remove it to book at the regular price.`,
          },
          { status: 400 },
        );
      }
      promo = check.promo;
      promoDocId = promoDoc.id;
    }

    const priceSummary = calculatePrice(
      { id: service.id, price: service.price, durationMinutes: service.durationMinutes },
      addons.map((a) => ({ id: a.id, price: a.price, durationMinutes: a.durationMinutes })),
      localStartTime,
      {
        enabled: bookingSettings.multiServiceDiscountEnabled ?? true,
        tier2Percent: bookingSettings.discountTier2Percent ?? 10,
        tier3Percent: bookingSettings.discountTier3Percent ?? 15,
      },
      eveningTiersForDate(
        normalizeEveningTiers(bookingSettings.eveningSurchargeTiers),
        localDate,
        normalizeWeekendSurcharge(
          bookingSettings.weekendSurchargeDays,
          bookingSettings.weekendSurchargeMultiplier,
        ),
      ),
      promo,
    );

    // 10a. Take one use of the promo before anything is created. The check above
    // can pass for two bookings at once on a code's last use; this atomic claim
    // lets only one of them have it.
    if (promoDocId !== null && !(await claimPromoUse(payload, promoDocId))) {
      return Response.json(
        {
          success: false,
          promoInvalid: true,
          message: "That promo code has reached its usage limit. Remove it to book at the regular price.",
        },
        { status: 400 },
      );
    }

    // 11. Save the booking first, so two requests for the same time can see
    // each other before either reaches the calendar.
    // Server-generated, not derived from submissionId: submissionId is supplied
    // by the client, so a client could choose a predictable one. The cancel link
    // must be unguessable.
    const cancelToken = randomUUID();
    const releasePromo = async () => {
      if (promoDocId === null) return;
      await releasePromoUse(payload, promoDocId).catch((err) =>
        console.error("[bookings] Promo use release failed:", err),
      );
    };

    let booking;
    try {
      booking = await payload.create({
        collection: "bookings",
        data: {
          submissionId,
          cancelToken,
          status: "confirmed",
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          service: serviceId,
          addons: normalizedAddonIds.map((id) => ({ addon: id })),
          notes: notes ?? null,
          localDate,
          localStartTime,
          localEndTime,
          timeZone: "America/New_York",
          totalPrice: priceSummary.total,
          discountPercent: priceSummary.discountPercent,
          discountAmount: priceSummary.discountAmount,
          promoCode: priceSummary.promoCode,
          promoDiscountAmount: priceSummary.promoDiscountAmount,
          eveningSurcharge: priceSummary.hasEveningSurcharge,
          calendarEventId: null,
          termsAcceptedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      await releasePromo();
      const duplicate = await payload.find({
        collection: "bookings",
        where: { submissionId: { equals: submissionId } },
        limit: 1,
        depth: 0,
      });
      if (duplicate.docs.length > 0) {
        return Response.json({
          success: true,
          message: "Already booked",
          eventId: duplicate.docs[0].calendarEventId ?? undefined,
        });
      }
      throw err;
    }

    // 12. If another booking for an overlapping time was saved just before this
    // one, this one backs out.
    if (await lostSlotRace(payload, { id: booking.id, localDate, localStartTime, localEndTime }, now)) {
      await payload.delete({ collection: "bookings", id: booking.id, depth: 0 });
      await releasePromo();
      return Response.json(
        { success: false, message: "The requested time slot is no longer available" },
        { status: 400 },
      );
    }

    // 13. Create the Google Calendar event (skip if already there or not configured)
    let calendarEventId: string | undefined =
      (await findEventBySubmissionId(calendarId, submissionId, localDate)) ?? undefined;

    if (!calendarEventId) {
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
          totalPrice: priceSummary.total,
          submissionId,
          notes,
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        if (errMsg !== "Google Calendar is not configured") {
          console.error("[bookings] Calendar event creation failed:", err);
        }
      }
    }

    if (calendarEventId) {
      await payload
        .update({ collection: "bookings", id: booking.id, data: { calendarEventId }, depth: 0 })
        .catch((err) => console.error("[bookings] Saving calendar event id failed:", err));
    }

    // 14. Send confirmation email + owner notification (non-blocking — failure does not fail the booking)
    const emailData = {
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      service: service.name,
      serviceId: service.id,
      addons: addons.map((a) => a.name),
      addonIds: normalizedAddonIds,
      localDate,
      localStartTime,
      localEndTime,
      timeZone: "America/New_York",
      totalPrice: priceSummary.total,
      hasEveningSurcharge: priceSummary.hasEveningSurcharge,
      eveningSurchargeAmount: priceSummary.eveningSurcharge,
      eveningSurchargeStart: priceSummary.eveningSurchargeStart ?? undefined,
      promoCode: priceSummary.promoCode ?? undefined,
      promoDiscountAmount: priceSummary.promoDiscountAmount,
      notes,
      calendarEventId,
      cancelToken,
      business: {
        name: businessSettings.businessName ?? undefined,
        address: businessSettings.address ?? undefined,
        phone: businessSettings.phone ?? undefined,
        email: businessSettings.email ?? undefined,
      },
    };
    // after(): Workers can stop work once the response is sent, so the sends
    // are registered to finish after it instead of floating.
    after(async () => {
      await Promise.all([
        sendConfirmationEmail(emailData).catch((err) => {
          console.error("[bookings] Confirmation email failed (non-fatal):", err);
        }),
        sendOwnerNotification(emailData).catch((err) => {
          console.error("[bookings] Owner notification failed (non-fatal):", err);
        }),
      ]);
    });

    return Response.json({
      success: true,
      message: "Appointment booked successfully. Check your email for confirmation.",
      eventId: calendarEventId,
      bookingId: booking.id,
    });
  } catch (err) {
    console.error("[bookings] Unexpected error:", err);
    return Response.json(
      { success: false, message: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}
