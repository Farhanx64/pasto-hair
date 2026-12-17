"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Scissors,
  Plus,
  Calendar,
  User,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertTriangle,
  Loader2,
  X,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  DEFAULT_EVENING_SURCHARGE_TIERS,
  DEFAULT_WEEKEND_SURCHARGE,
  eveningTierFor,
  eveningTiersForDate,
  normalizeEveningTiers,
  normalizeWeekendSurcharge,
  promoDiscountFor,
  type WeekendSurcharge,
} from "@/src/lib/booking/pricing";
import { describePromo } from "@/src/lib/booking/promo";
import type { AppliedPromo, EveningSurchargeTier } from "@/src/lib/booking/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { Footer } from "@/components/layout/Footer";
import { PageWrapper } from "@/components/layout/PageWrapper";
import { isValidEmail } from "@/src/lib/booking/validation";
import { addonAllowedFor } from "@/src/lib/booking/addons";

// ── Types ──────────────────────────────────────────────────────────────────
interface ServiceData {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  description?: string | null;
}

interface AddonData {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  description?: string | null;
  services?: (string | { id?: string | null })[] | null;
}

interface AvailabilityResponse {
  slots: string[];
  availabilityUnavailable?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────
function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${hour}:${m.toString().padStart(2, "0")} ${period}`;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

const STEPS = ["Service", "Add-ons", "Date & Time", "Your Info", "Confirm"] as const;
type Step = 0 | 1 | 2 | 3 | 4;

// Fallback defaults for the receipt display. The live values are read from the
// booking-settings global at runtime (see loadSettings); these are only used as
// initial state and if that fetch fails. The server re-prices authoritatively on submit.
const DISCOUNT_ENABLED = true;
const DISCOUNT_TIER2_PERCENT = 10; // exactly 2 services
const DISCOUNT_TIER3_PERCENT = 15; // 3+ services

// Render fractional totals cleanly; whole dollars stay unadorned.
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

// ── Main component with Suspense for useSearchParams ───────────────────────
export default function BookingPage() {
  return (
    <React.Suspense fallback={null}>
      <BookingPageInner />
    </React.Suspense>
  );
}

function BookingPageInner() {
  const searchParams = useSearchParams();
  const preselectedServiceId = searchParams.get("service");
  // Rebook deep link (from the "Book this again" link in a past confirmation
  // email): service + addon ids and the customer's own contact info, so a
  // repeat customer only has to pick a new date and time. Read once on mount
  // — searchParams itself never changes after that on this page.
  const [rebookAddonIds] = React.useState<string[]>(() => {
    const raw = searchParams.get("addons");
    return raw ? raw.split(",").filter(Boolean) : [];
  });
  const [rebookName] = React.useState(searchParams.get("name") ?? "");
  const [rebookEmail] = React.useState(searchParams.get("email") ?? "");
  const [rebookPhone] = React.useState(searchParams.get("phone") ?? "");
  const isRebook =
    !!preselectedServiceId && !!rebookName && !!rebookEmail && !!rebookPhone;

  // Data
  const [services, setServices] = React.useState<ServiceData[]>([]);
  const [addons, setAddons] = React.useState<AddonData[]>([]);
  const [loadingData, setLoadingData] = React.useState(true);

  // Booking settings (from the booking-settings global; fallbacks match server defaults)
  const [eveningTiers, setEveningTiers] = React.useState<EveningSurchargeTier[]>(
    DEFAULT_EVENING_SURCHARGE_TIERS,
  );
  const [weekendSurcharge, setWeekendSurcharge] =
    React.useState<WeekendSurcharge>(DEFAULT_WEEKEND_SURCHARGE);
  const [discountEnabled, setDiscountEnabled] = React.useState(DISCOUNT_ENABLED);
  const [tier2, setTier2] = React.useState(DISCOUNT_TIER2_PERCENT);
  const [tier3, setTier3] = React.useState(DISCOUNT_TIER3_PERCENT);

  // Mobile receipt bar
  const [receiptExpanded, setReceiptExpanded] = React.useState(false);

  // Step state — a full rebook link (service + contact info all present)
  // skips straight to Date & Time; a service link (BOOK on a service) opens
  // on Add-ons. Back still returns to the service list.
  const [step, setStep] = React.useState<Step>(
    isRebook ? 2 : preselectedServiceId ? 1 : 0,
  );

  // Selections
  const [selectedServiceId, setSelectedServiceId] = React.useState<string>(
    preselectedServiceId ?? ""
  );
  const [selectedAddonIds, setSelectedAddonIds] = React.useState<Set<string>>(new Set());
  const [selectedDate, setSelectedDate] = React.useState<string>("");
  const [selectedTime, setSelectedTime] = React.useState<string>("");

  // Customer info
  const [name, setName] = React.useState(rebookName);
  const [email, setEmail] = React.useState(rebookEmail);
  const [phone, setPhone] = React.useState(rebookPhone);
  const [notes, setNotes] = React.useState("");
  const [agreedToTerms, setAgreedToTerms] = React.useState(false);

  // Promo code — checked via /api/promo for display; /api/book re-checks it
  const [promoInput, setPromoInput] = React.useState("");
  const [appliedPromo, setAppliedPromo] = React.useState<AppliedPromo | null>(null);
  const [applyingPromo, setApplyingPromo] = React.useState(false);
  const [promoError, setPromoError] = React.useState<string | null>(null);

  // Availability
  const [slots, setSlots] = React.useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = React.useState(false);
  const [availabilityUnavailable, setAvailabilityUnavailable] = React.useState(false);

  // Submission
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = React.useState(false);
  const [confirmedBooking, setConfirmedBooking] = React.useState<{
    name: string;
    service: string;
    date: string;
    time: string;
  } | null>(null);

  // ── Signed-in prefill ──
  // If the customer has an account session, fill in whatever contact fields
  // are still empty (a rebook link's values win). Signed out is the normal
  // case and changes nothing — booking never requires an account.
  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/account/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.signedIn) return;
        setName((v) => v || data.name || "");
        setEmail((v) => v || data.email || "");
        setPhone((v) => v || data.phone || "");
      })
      .catch(() => {
        // prefill is a convenience — ignore failures
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Load services + addons on mount ──
  React.useEffect(() => {
    async function load() {
      try {
        const [sRes, aRes] = await Promise.all([
          fetch("/api/services?where[active][equals]=true&sort=sortOrder&limit=100"),
          fetch("/api/addons?where[active][equals]=true&limit=100&depth=0"),
        ]);
        const sData = await sRes.json();
        const aData = await aRes.json();
        const loadedAddons: AddonData[] = aData.docs ?? [];
        const loadedServices: ServiceData[] = sData.docs ?? [];
        setServices(loadedServices);
        setAddons(loadedAddons);

        // A link to a retired or unknown service falls back to the service list.
        if (
          preselectedServiceId &&
          !loadedServices.some((svc) => svc.id === preselectedServiceId)
        ) {
          setSelectedServiceId("");
          setStep(0);
        }

        // Cross-check rebook addon ids against what's actually still active —
        // an id from an old confirmation email may since have been retired.
        if (rebookAddonIds.length > 0) {
          const rebookServiceId = preselectedServiceId ?? "";
          const validIds = new Set(
            loadedAddons
              .filter((a) => addonAllowedFor(a, rebookServiceId))
              .map((a) => a.id),
          );
          setSelectedAddonIds(
            new Set(rebookAddonIds.filter((id) => validIds.has(id)))
          );
        }
      } catch {
        // silently fail — user can still proceed if partial
      } finally {
        setLoadingData(false);
      }
    }
    load();

    // Load booking-settings global so the receipt mirrors the admin (source of truth).
    async function loadSettings() {
      try {
        const res = await fetch("/api/globals/booking-settings");
        const data = await res.json();
        setEveningTiers(normalizeEveningTiers(data.eveningSurchargeTiers));
        setWeekendSurcharge(
          normalizeWeekendSurcharge(data.weekendSurchargeDays, data.weekendSurchargeMultiplier),
        );
        if (typeof data.multiServiceDiscountEnabled === "boolean")
          setDiscountEnabled(data.multiServiceDiscountEnabled);
        if (typeof data.discountTier2Percent === "number") setTier2(data.discountTier2Percent);
        if (typeof data.discountTier3Percent === "number") setTier3(data.discountTier3Percent);
      } catch {
        // keep fallback defaults
      }
    }
    loadSettings();
  }, [rebookAddonIds, preselectedServiceId]);

  // Switching service drops add-ons that aren't offered with the new one.
  React.useEffect(() => {
    if (addons.length === 0) return;
    setSelectedAddonIds((prev) => {
      const kept = new Set(
        Array.from(prev).filter((id) => {
          const addon = addons.find((a) => a.id === id);
          return addon ? addonAllowedFor(addon, selectedServiceId) : false;
        }),
      );
      return kept.size === prev.size ? prev : kept;
    });
  }, [selectedServiceId, addons]);

  // ── Fetch availability when date/service/addons change ──
  React.useEffect(() => {
    if (!selectedDate || !selectedServiceId) {
      setSlots([]);
      return;
    }

    setLoadingSlots(true);
    setSelectedTime("");
    setAvailabilityUnavailable(false);

    const params = new URLSearchParams({
      date: selectedDate,
      serviceId: selectedServiceId,
    });
    selectedAddonIds.forEach((id) => params.append("addonIds", id));

    // Typing a date fires a fetch per keystroke; only the latest may land.
    let stale = false;
    fetch(`/api/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((data: AvailabilityResponse) => {
        if (stale) return;
        setSlots(data.slots ?? []);
        setAvailabilityUnavailable(data.availabilityUnavailable ?? false);
      })
      .catch(() => {
        if (stale) return;
        setSlots([]);
        setAvailabilityUnavailable(true);
      })
      .finally(() => {
        if (!stale) setLoadingSlots(false);
      });
    return () => {
      stale = true;
    };
  }, [selectedDate, selectedServiceId, selectedAddonIds]);

  // ── Price calculation ──
  const selectedService = services.find((s) => s.id === selectedServiceId);
  const offeredAddons = addons.filter((a) => addonAllowedFor(a, selectedServiceId));
  const selectedAddons = offeredAddons.filter((a) => selectedAddonIds.has(a.id));

  const servicePrice = selectedService?.price ?? 0;
  const addonsPrice = selectedAddons.reduce((sum, a) => sum + a.price, 0);

  // Evening tiers for the picked date (weekend days cost more).
  const dayTiers = eveningTiersForDate(eveningTiers, selectedDate, weekendSurcharge);
  const eveningAmount = selectedTime
    ? (eveningTierFor(dayTiers, selectedTime)?.amount ?? 0)
    : 0;
  const isSurcharge = eveningAmount > 0;

  // ── Multi-service discount (display-only; server re-prices on submit) ──
  const subtotal = servicePrice + addonsPrice;
  const serviceCount = selectedService ? 1 + selectedAddonIds.size : 0;
  const discountPercent =
    discountEnabled && selectedService
      ? serviceCount >= 3
        ? tier3
        : serviceCount === 2
          ? tier2
          : 0
      : 0;
  const discountAmount = Math.round(subtotal * discountPercent) / 100;

  // ── Promo code (stacks after the multi-service discount, never touches the surcharge) ──
  const promoDiscountAmount = promoDiscountFor(
    Math.round((subtotal - discountAmount) * 100) / 100,
    appliedPromo
  );

  const totalPrice =
    Math.round(
      (servicePrice + addonsPrice - discountAmount - promoDiscountAmount + eveningAmount) * 100
    ) / 100;

  // ── Step validation ──
  const canProceed: Record<Step, boolean> = {
    0: !!selectedServiceId,
    1: true,
    2: !!selectedDate && !!selectedTime,
    3: name.trim().length > 0 && isValidEmail(email) && phone.trim().length > 0,
    4: true,
  };

  const next = () => {
    if (step < 4) setStep((s) => (s + 1) as Step);
  };
  const back = () => {
    if (step > 0) setStep((s) => (s - 1) as Step);
  };

  // ── Promo code ──
  const applyPromo = async () => {
    const code = promoInput.trim();
    if (!code) return;
    setApplyingPromo(true);
    setPromoError(null);
    try {
      const res = await fetch("/api/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<AppliedPromo> & {
        valid?: boolean;
        message?: string;
      };
      if (data.valid && data.code && data.type && typeof data.value === "number") {
        setAppliedPromo({ code: data.code, type: data.type, value: data.value });
        setPromoInput("");
      } else {
        setPromoError(data.message ?? "That promo code couldn't be applied.");
      }
    } catch {
      setPromoError("Couldn't check that code right now. Please try again.");
    } finally {
      setApplyingPromo(false);
    }
  };

  const removePromo = () => {
    setAppliedPromo(null);
    setPromoError(null);
  };

  // ── Submit ──
  const handleSubmit = async () => {
    if (!selectedServiceId || !selectedDate || !selectedTime || !agreedToTerms) return;
    setSubmitting(true);
    setSubmitError(null);

    const payload = {
      name,
      email,
      phone,
      serviceId: selectedServiceId,
      addonIds: Array.from(selectedAddonIds),
      notes,
      localDate: selectedDate,
      localStartTime: selectedTime,
      submissionId: crypto.randomUUID(),
      acceptedTerms: agreedToTerms,
      promoCode: appliedPromo?.code,
    };

    try {
      // /api/book, not /api/bookings — the latter is Payload's REST path for the
      // bookings collection, and a static route there shadows it.
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string; promoInvalid?: boolean };
        // The code stopped being valid between Apply and Confirm. Drop it so the
        // receipt shows the regular price before they confirm again.
        if (err.promoInvalid) {
          setAppliedPromo(null);
          setPromoError(err.message ?? "That promo code is no longer valid.");
        }
        throw new Error(err.message ?? `Server error ${res.status}`);
      }

      setConfirmedBooking({
        name,
        service: selectedService?.name ?? "",
        date: selectedDate,
        time: selectedTime,
      });
      setSubmitSuccess(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Something went wrong. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ── Success screen ──
  if (submitSuccess && confirmedBooking) {
    return (
      <PageWrapper className="booking-page flex flex-col min-h-screen">
        <div className="flex-1 flex items-center justify-center px-4 py-20">
          <GlassCard className="max-w-md w-full p-10 text-center flex flex-col items-center gap-6">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center"
              style={{
                background: "color-mix(in srgb, var(--accent) 15%, transparent)",
                border: "1px solid color-mix(in srgb, var(--accent) 30%, transparent)",
                boxShadow: "0 0 40px color-mix(in srgb, var(--accent) 15%, transparent)",
              }}
            >
              <Check className="text-accent" size={32} />
            </div>
            <div>
              <h1 className="font-[family-name:var(--font-oswald)] text-2xl font-bold uppercase tracking-widest text-foreground mb-2">
                Booking Confirmed
              </h1>
              <p className="font-[family-name:var(--font-montserrat)] text-muted text-sm">
                You&apos;re all set, {confirmedBooking.name}.
              </p>
            </div>
            <div className="w-full flex flex-col gap-2">
              <ConfirmRow label="Service" value={confirmedBooking.service} />
              <ConfirmRow label="Date" value={confirmedBooking.date} />
              <ConfirmRow label="Time" value={formatTime12(confirmedBooking.time)} />
            </div>
            <p className="font-[family-name:var(--font-montserrat)] text-xs text-muted">
              A confirmation has been sent to {email}.
            </p>
          </GlassCard>
        </div>
        <Footer hideMobileCTA />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper className="booking-page flex flex-col min-h-screen">
      <div className="flex-1 py-16 pb-28 lg:pb-0 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1200px] mx-auto">
          {/* Header */}
          <div className="text-center mb-10">
            <p className="eyebrow mb-3">Reserve your chair</p>
            <h1
              className="font-[family-name:var(--font-oswald)] font-bold uppercase tracking-widest text-foreground"
              style={{ fontSize: "clamp(2rem, 5vw, 3.5rem)" }}
            >
              BOOK NOW
            </h1>
          </div>

          {/* Step indicator */}
          <div className="mb-10" role="navigation" aria-label="Booking steps">
            <div className="flex items-center gap-1 justify-center mb-3">
              {STEPS.map((label, i) => (
                <React.Fragment key={label}>
                  <div
                    role="group"
                    aria-label={`Step ${i + 1}: ${label}${i < step ? " (completed)" : i === step ? " (current)" : ""}`}
                    aria-current={i === step ? "step" : undefined}
                    className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-semibold font-[family-name:var(--font-montserrat)] transition-all duration-200 ${
                      i <= step ? "text-background" : "text-muted bg-[rgb(var(--tint-rgb)/0.06)]"
                    }`}
                    style={
                      i === step
                        ? {
                            background: "linear-gradient(135deg, var(--accent), var(--accent-strong))",
                            boxShadow: "0 0 12px color-mix(in srgb, var(--accent) 35%, transparent)",
                          }
                        : i < step
                          ? { background: "linear-gradient(135deg, var(--accent), var(--accent-strong))" }
                          : undefined
                    }
                  >
                    {i < step ? <Check size={14} aria-hidden="true" /> : i + 1}
                  </div>
                  {i < STEPS.length - 1 && (
                    <div
                      className="flex-1 h-px max-w-[40px]"
                      style={{
                        background:
                          i < step
                            ? "linear-gradient(90deg, var(--accent), var(--accent-strong))"
                            : "rgb(var(--tint-rgb)/0.1)",
                      }}
                    />
                  )}
                </React.Fragment>
              ))}
            </div>
            <p className="font-[family-name:var(--font-montserrat)] text-xs text-muted text-center">
              Step {step + 1} of {STEPS.length} — {STEPS[step]}
            </p>
          </div>

          {/* Layout: mobile = single column, desktop = form + sidebar */}
          <div className="lg:grid lg:grid-cols-3 lg:gap-10">
            {/* Main form */}
            <div className="lg:col-span-2">
              <div key={step} className="step-enter">
              {/* ── Step 0: Select service ── */}
              {step === 0 && (
                <StepSection title="Select a Service" icon={Scissors}>
                  {loadingData ? (
                    <div className="flex items-center justify-center py-16 text-muted">
                      <Loader2 size={28} className="animate-spin" />
                    </div>
                  ) : services.length === 0 ? (
                    <p className="font-[family-name:var(--font-montserrat)] text-muted">
                      No services available right now.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {services.map((service) => (
                        <ServiceCard
                          key={service.id}
                          service={service}
                          selected={selectedServiceId === service.id}
                          onSelect={() => setSelectedServiceId(service.id)}
                        />
                      ))}
                    </div>
                  )}
                </StepSection>
              )}

              {/* ── Step 1: Add-ons ── */}
              {step === 1 && (
                <StepSection title="Add-ons (Optional)" icon={Plus}>
                  {loadingData ? (
                    <div className="flex items-center justify-center py-16 text-muted">
                      <Loader2 size={28} className="animate-spin" />
                    </div>
                  ) : offeredAddons.length === 0 ? (
                    <p className="font-[family-name:var(--font-montserrat)] text-muted">
                      No add-ons available right now.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {offeredAddons.map((addon) => (
                        <AddonCard
                          key={addon.id}
                          addon={addon}
                          selected={selectedAddonIds.has(addon.id)}
                          onToggle={() => {
                            setSelectedAddonIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(addon.id)) next.delete(addon.id);
                              else next.add(addon.id);
                              return next;
                            });
                          }}
                        />
                      ))}
                    </div>
                  )}
                </StepSection>
              )}

              {/* ── Step 2: Date + Time ── */}
              {step === 2 && (
                <StepSection title="Pick a Date & Time" icon={Calendar}>
                  {availabilityUnavailable && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="mb-5 flex items-start gap-3 px-4 py-3 rounded-xl"
                      style={{
                        background: "rgb(var(--destructive-rgb)/0.08)",
                        border: "1px solid rgb(var(--destructive-rgb)/0.2)",
                      }}
                    >
                      <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" color="var(--destructive)" aria-hidden="true" />
                      <p className="font-[family-name:var(--font-montserrat)] text-sm text-destructive">
                        Availability temporarily unavailable — shown times may not reflect
                        real-time bookings.
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col gap-5">
                    <FormField label="Date" htmlFor="booking-date">
                      <input
                        id="booking-date"
                        type="date"
                        inputMode="none"
                        min={todayISO()}
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full rounded-xl px-4 py-3.5 text-foreground font-[family-name:var(--font-montserrat)] text-base transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent/50"
                        style={{
                          background: "rgb(var(--tint-rgb)/0.05)",
                          border: "1px solid rgb(var(--tint-rgb)/0.1)",
                          minHeight: "48px",
                        }}
                      />
                    </FormField>

                    <FormField label="Time" htmlFor="booking-time">
                      <div className="relative">
                        <select
                          id="booking-time"
                          value={selectedTime}
                          onChange={(e) => setSelectedTime(e.target.value)}
                          disabled={!selectedDate || loadingSlots}
                          className="w-full rounded-xl px-4 py-3.5 text-foreground font-[family-name:var(--font-montserrat)] text-base transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent/50 disabled:opacity-50 disabled:cursor-not-allowed appearance-none"
                          style={{
                            background: "rgb(var(--tint-rgb)/0.05)",
                            border: "1px solid rgb(var(--tint-rgb)/0.1)",
                            minHeight: "48px",
                            }}
                        >
                          {loadingSlots ? (
                            <option value="">Checking availability...</option>
                          ) : slots.length === 0 ? (
                            <option value="">
                              {selectedDate ? "No slots available" : "Select a date first"}
                            </option>
                          ) : (
                            <>
                              <option value="">Select a time</option>
                              {slots.map((slot) => {
                                const tier = eveningTierFor(dayTiers, slot);
                                return (
                                  <option key={slot} value={slot}>
                                    {formatTime12(slot)}
                                    {tier ? ` (+$${tier.amount} evening rate)` : ""}
                                  </option>
                                );
                              })}
                            </>
                          )}
                        </select>
                        {loadingSlots ? (
                          <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
                            <Loader2 size={16} className="animate-spin text-muted" />
                          </div>
                        ) : (
                          <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
                            <Clock size={16} color="currentColor" className="text-muted" />
                          </div>
                        )}
                      </div>
                    </FormField>
                  </div>
                </StepSection>
              )}

              {/* ── Step 3: Customer info ── */}
              {step === 3 && (
                <StepSection title="Your Info" icon={User}>
                  <div className="flex flex-col gap-5">
                    <FormField label="Full Name" htmlFor="booking-name" required>
                      <input
                        id="booking-name"
                        type="text"
                        inputMode="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="John Doe"
                        className="w-full rounded-xl px-4 py-3.5 text-foreground font-[family-name:var(--font-montserrat)] text-base placeholder:text-muted/60 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-accent/50"
                        style={{
                          background: "rgb(var(--tint-rgb)/0.05)",
                          border: "1px solid rgb(var(--tint-rgb)/0.1)",
                          minHeight: "48px",
                        }}
                      />
                    </FormField>

                    <FormField label="Email" htmlFor="booking-email" required>
                      <input
                        id="booking-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="john@example.com"
                        className="w-full rounded-xl px-4 py-3.5 text-foreground font-[family-name:var(--font-montserrat)] text-base placeholder:text-muted/60 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-accent/50"
                        aria-invalid={email.length > 0 && !isValidEmail(email)}
                        style={{
                          background: "rgb(var(--tint-rgb)/0.05)",
                          border: "1px solid rgb(var(--tint-rgb)/0.1)",
                          minHeight: "48px",
                        }}
                      />
                      {email.length > 0 && !isValidEmail(email) && (
                        <p role="alert" className="font-[family-name:var(--font-montserrat)] text-xs text-destructive mt-1.5">
                          Enter a valid email address, like john@example.com.
                        </p>
                      )}
                    </FormField>

                    <FormField label="Phone" htmlFor="booking-phone" required>
                      <input
                        id="booking-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 (555) 000-0000"
                        className="w-full rounded-xl px-4 py-3.5 text-foreground font-[family-name:var(--font-montserrat)] text-base placeholder:text-muted/60 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-accent/50"
                        style={{
                          background: "rgb(var(--tint-rgb)/0.05)",
                          border: "1px solid rgb(var(--tint-rgb)/0.1)",
                          minHeight: "48px",
                        }}
                      />
                    </FormField>

                    <FormField label="Notes (optional)" htmlFor="booking-notes">
                      <textarea
                        id="booking-notes"
                        inputMode="text"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Any requests or special instructions..."
                        className="w-full rounded-xl px-4 py-3.5 text-foreground font-[family-name:var(--font-montserrat)] text-base placeholder:text-muted/60 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-accent/50 resize-none"
                        style={{
                          background: "rgb(var(--tint-rgb)/0.05)",
                          border: "1px solid rgb(var(--tint-rgb)/0.1)",
                          minHeight: "80px",
                        }}
                      />
                    </FormField>
                  </div>
                </StepSection>
              )}

              {/* ── Step 4: Confirm ── */}
              {step === 4 && (
                <StepSection title="Confirm Booking" icon={Check}>
                  <div className="flex flex-col gap-4 mb-6">
                    <ConfirmRow label="Service" value={selectedService?.name ?? "—"} />
                    {selectedAddons.length > 0 && (
                      <ConfirmRow
                        label="Add-ons"
                        value={selectedAddons.map((a) => a.name).join(", ")}
                      />
                    )}
                    <ConfirmRow label="Date" value={selectedDate} />
                    <ConfirmRow
                      label="Time"
                      value={selectedTime ? formatTime12(selectedTime) : "—"}
                    />
                    <ConfirmRow label="Name" value={name} />
                    <ConfirmRow label="Email" value={email} />
                    <ConfirmRow label="Phone" value={phone} />
                    {notes && <ConfirmRow label="Notes" value={notes} />}
                    <FormField label="Promo code (optional)" htmlFor="booking-promo">
                      {appliedPromo ? (
                        <div
                          className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                          style={{
                            background: "color-mix(in srgb, var(--accent) 8%, transparent)",
                            border: "1px solid color-mix(in srgb, var(--accent) 25%, transparent)",
                            minHeight: "48px",
                          }}
                        >
                          <span className="min-w-0 wrap-anywhere font-[family-name:var(--font-montserrat)] text-sm text-foreground">
                            <Check size={14} className="inline mr-1.5 -mt-0.5 text-accent" aria-hidden="true" />
                            {appliedPromo.code} applied
                          </span>
                          <button
                            type="button"
                            onClick={removePromo}
                            className="flex-shrink-0 font-[family-name:var(--font-montserrat)] text-xs font-semibold text-muted hover:text-foreground transition-colors duration-150 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            id="booking-promo"
                            type="text"
                            autoComplete="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            value={promoInput}
                            onChange={(e) => {
                              setPromoInput(e.target.value);
                              setPromoError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                applyPromo();
                              }
                            }}
                            placeholder="Enter code"
                            aria-invalid={!!promoError}
                            className="flex-1 min-w-0 rounded-xl px-4 py-3.5 text-foreground font-[family-name:var(--font-montserrat)] text-base uppercase placeholder:normal-case placeholder:text-muted/60 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-accent/50"
                            style={{
                              background: "rgb(var(--tint-rgb)/0.05)",
                              border: "1px solid rgb(var(--tint-rgb)/0.1)",
                              minHeight: "48px",
                            }}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={applyPromo}
                            disabled={applyingPromo || !promoInput.trim()}
                          >
                            {applyingPromo ? <Loader2 size={16} className="animate-spin" /> : "Apply"}
                          </Button>
                        </div>
                      )}
                      {promoError && (
                        <p role="alert" className="font-[family-name:var(--font-montserrat)] text-xs text-destructive mt-1.5">
                          {promoError}
                        </p>
                      )}
                    </FormField>
                    {discountAmount > 0 && (
                      <div className="flex justify-between items-start gap-4">
                        <span className="font-[family-name:var(--font-montserrat)] text-sm text-accent flex-shrink-0">
                          Multi-service discount ({discountPercent}%)
                        </span>
                        <span className="font-[family-name:var(--font-montserrat)] text-sm text-accent text-right tabular-nums">
                          −{money(discountAmount)}
                        </span>
                      </div>
                    )}
                    {appliedPromo && (
                      <div className="flex justify-between items-start gap-4">
                        <span className="min-w-0 wrap-anywhere font-[family-name:var(--font-montserrat)] text-sm text-accent">
                          Promo {appliedPromo.code} ({describePromo(appliedPromo)})
                        </span>
                        <span className="flex-shrink-0 whitespace-nowrap font-[family-name:var(--font-montserrat)] text-sm text-accent text-right tabular-nums">
                          −{money(promoDiscountAmount)}
                        </span>
                      </div>
                    )}
                    <div
                      className="pt-3 mt-1 border-t flex justify-between items-center"
                      style={{ borderColor: "rgb(var(--tint-rgb)/0.08)" }}
                    >
                      <span className="font-[family-name:var(--font-montserrat)] text-sm font-semibold text-foreground">
                        Total
                      </span>
                      <span
                        className="font-[family-name:var(--font-montserrat)] text-xl font-bold tabular-nums"
                        style={{ color: "var(--champagne)" }}
                      >
                        {money(totalPrice)}
                        {isSurcharge && (
                          <span className="font-normal text-sm text-muted ml-1">
                            (incl. {money(eveningAmount)} evening)
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Terms consent — /api/book rejects the booking without it */}
                  <label
                    htmlFor="booking-terms"
                    className="mb-5 flex items-start gap-3 cursor-pointer"
                  >
                    <input
                      id="booking-terms"
                      type="checkbox"
                      required
                      checked={agreedToTerms}
                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                      className="mt-0.5 h-5 w-5 flex-shrink-0 cursor-pointer rounded accent-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                    />
                    <span className="font-[family-name:var(--font-montserrat)] text-sm text-foreground leading-relaxed">
                      I agree to the{" "}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent underline underline-offset-2 hover:text-foreground transition-colors duration-150"
                      >
                        Terms of Service
                      </a>
                      <span className="text-accent ml-0.5">*</span>
                    </span>
                  </label>

                  {submitError && (
                    <div
                      role="alert"
                      aria-live="assertive"
                      className="mb-5 flex items-start gap-3 px-4 py-3 rounded-xl"
                      style={{
                        background: "rgb(var(--destructive-rgb)/0.08)",
                        border: "1px solid rgb(var(--destructive-rgb)/0.2)",
                      }}
                    >
                      <X size={16} className="mt-0.5 flex-shrink-0" color="var(--destructive)" aria-hidden="true" />
                      <p className="font-[family-name:var(--font-montserrat)] text-sm text-destructive">
                        {submitError}
                      </p>
                    </div>
                  )}

                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={submitting || !agreedToTerms}
                    onClick={handleSubmit}
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={18} className="animate-spin mr-2" />
                        Confirming...
                      </>
                    ) : (
                      "Confirm Booking"
                    )}
                  </Button>
                </StepSection>
              )}
              </div>

              {/* Navigation */}
              <div className="flex items-center justify-between mt-6">
                <Button
                  variant="ghost"
                  size="md"
                  onClick={back}
                  disabled={step === 0}
                  className="gap-1.5"
                >
                  <ChevronLeft size={18} /> Back
                </Button>

                {step < 4 && (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={next}
                    disabled={!canProceed[step]}
                    className="gap-1.5"
                  >
                    {step === 3 ? "Review" : "Next"} <ChevronRight size={18} />
                  </Button>
                )}
              </div>
            </div>

            {/* ── Desktop sidebar: live summary ── */}
            <aside className="hidden lg:block">
              <GlassCard className="p-6 sticky top-24" hover={false}>
                <h3 className="font-[family-name:var(--font-oswald)] text-base font-semibold uppercase tracking-widest text-foreground mb-5">
                  Summary
                </h3>
                <div className="flex flex-col gap-3">
                  <SummaryRow
                    label={selectedService?.name ?? "No service selected"}
                    value={selectedService ? `$${selectedService.price}` : "—"}
                    muted={!selectedService}
                  />
                  {selectedAddons.map((a) => (
                    <SummaryRow key={a.id} label={a.name} value={`+$${a.price}`} />
                  ))}
                  {isSurcharge && (
                    <SummaryRow label="Evening rate" value={`+${money(eveningAmount)}`} accent />
                  )}
                  {discountAmount > 0 && (
                    <SummaryRow
                      label={`Multi-service discount (${discountPercent}%)`}
                      value={`−${money(discountAmount)}`}
                      accent
                    />
                  )}
                  {appliedPromo && (
                    <SummaryRow
                      label={`Promo ${appliedPromo.code}`}
                      value={`−${money(promoDiscountAmount)}`}
                      accent
                    />
                  )}
                  {(selectedDate || selectedTime) && (
                    <div
                      className="pt-3 mt-1 border-t"
                      style={{ borderColor: "rgb(var(--tint-rgb)/0.08)" }}
                    >
                      {selectedDate && (
                        <p className="font-[family-name:var(--font-montserrat)] text-xs text-muted">
                          {selectedDate}
                        </p>
                      )}
                      {selectedTime && (
                        <p className="font-[family-name:var(--font-montserrat)] text-xs text-muted">
                          {formatTime12(selectedTime)}
                        </p>
                      )}
                    </div>
                  )}
                  <div
                    className="pt-3 mt-1 border-t flex justify-between items-center"
                    style={{ borderColor: "rgb(var(--tint-rgb)/0.08)" }}
                  >
                    <span className="font-[family-name:var(--font-montserrat)] text-sm font-semibold text-foreground">
                      Total
                    </span>
                    <span
                      className="font-[family-name:var(--font-montserrat)] text-xl font-bold tabular-nums"
                      style={{ color: "var(--champagne)" }}
                    >
                      {money(totalPrice)}
                    </span>
                  </div>
                </div>
              </GlassCard>
            </aside>
          </div>
        </div>
      </div>

      {/* ── Mobile sticky receipt bar ── */}
      <div
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-4 pt-3"
        style={{
          background: "color-mix(in srgb, var(--background) 95%, transparent)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          borderTop: "1px solid rgb(var(--tint-rgb)/0.08)",
          paddingBottom: "max(12px, env(safe-area-inset-bottom))",
        }}
      >
        <div className="max-w-[1200px] mx-auto">
          {/* Expanded line items */}
          <div
            className="overflow-hidden transition-all duration-200"
            style={{
              maxHeight: receiptExpanded ? "300px" : "0px",
              opacity: receiptExpanded ? 1 : 0,
            }}
          >
            <div className="flex flex-col gap-2 pb-3">
              <SummaryRow
                label={selectedService?.name ?? "No service selected"}
                value={selectedService ? `$${selectedService.price}` : "—"}
                muted={!selectedService}
              />
              {selectedAddons.map((a) => (
                <SummaryRow key={a.id} label={a.name} value={`+$${a.price}`} />
              ))}
              {isSurcharge && (
                <SummaryRow label="Evening rate" value={`+${money(eveningAmount)}`} accent />
              )}
              {discountAmount > 0 && (
                <SummaryRow
                  label={`Multi-service discount (${discountPercent}%)`}
                  value={`−${money(discountAmount)}`}
                  accent
                />
              )}
              {appliedPromo && (
                <SummaryRow
                  label={`Promo ${appliedPromo.code}`}
                  value={`−${money(promoDiscountAmount)}`}
                  accent
                />
              )}
            </div>
          </div>

          {/* Collapsed total row */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-[family-name:var(--font-montserrat)] text-sm font-semibold text-foreground">
                Total
              </span>
              <span
                className="font-[family-name:var(--font-montserrat)] text-lg font-bold tabular-nums"
                style={{ color: "var(--champagne)" }}
              >
                {money(totalPrice)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReceiptExpanded((v) => !v)}
              aria-expanded={receiptExpanded}
              aria-label={receiptExpanded ? "Hide receipt details" : "Show receipt details"}
              className="flex items-center justify-center w-9 h-9 rounded-full text-muted hover:text-foreground transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent/50"
              style={{ background: "rgb(var(--tint-rgb)/0.06)" }}
            >
              {receiptExpanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
            </button>
          </div>
        </div>
      </div>

      <Footer hideMobileCTA />
    </PageWrapper>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────
function StepSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6">
      <div className="flex items-center gap-2 mb-5">
        <Icon className="text-accent" size={20} />
        <h2 className="font-[family-name:var(--font-oswald)] text-xl font-semibold uppercase tracking-wide text-foreground">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function ServiceCard({
  service,
  selected,
  onSelect,
}: {
  service: ServiceData;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="booking-choice text-left w-full rounded-2xl p-5 transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-accent/50"
      style={{
        background: selected ? "color-mix(in srgb, var(--accent) 8%, transparent)" : "rgb(var(--tint-rgb)/0.04)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        border: selected
          ? "1px solid color-mix(in srgb, var(--accent) 40%, transparent)"
          : "1px solid rgb(var(--tint-rgb)/0.08)",
        boxShadow: selected ? "0 0 16px color-mix(in srgb, var(--accent) 12%, transparent)" : "none",
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1">
          <p className="font-[family-name:var(--font-oswald)] text-base font-semibold uppercase tracking-wide text-foreground">
            {service.name}
          </p>
          {service.description && (
            <p className="font-[family-name:var(--font-montserrat)] text-xs text-muted mt-1">
              {service.description}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <span
            className="font-[family-name:var(--font-montserrat)] text-lg font-bold tabular-nums"
            style={{ color: "var(--champagne)" }}
          >
            ${service.price}
          </span>
          <span
            className="font-[family-name:var(--font-montserrat)] text-xs px-2 py-0.5 rounded-full text-muted"
            style={{ background: "rgb(var(--tint-rgb)/0.06)" }}
          >
            {service.durationMinutes} min
          </span>
        </div>
        <div
          className="w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-all duration-150"
          style={{
            background: selected ? "linear-gradient(135deg, var(--accent), var(--accent-strong))" : "transparent",
            borderColor: selected ? "var(--accent)" : "rgb(var(--tint-rgb)/0.2)",
          }}
        >
          {selected && <Check className="text-background" size={12} strokeWidth={3} />}
        </div>
      </div>
    </button>
  );
}

function AddonCard({
  addon,
  selected,
  onToggle,
}: {
  addon: AddonData;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className="booking-choice text-left w-full rounded-2xl p-5 transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-accent/50"
      style={{
        background: selected ? "color-mix(in srgb, var(--accent) 8%, transparent)" : "rgb(var(--tint-rgb)/0.04)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        border: selected
          ? "1px solid color-mix(in srgb, var(--accent) 40%, transparent)"
          : "1px solid rgb(var(--tint-rgb)/0.08)",
        boxShadow: selected ? "0 0 16px color-mix(in srgb, var(--accent) 12%, transparent)" : "none",
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1">
          <p className="font-[family-name:var(--font-oswald)] text-base font-semibold uppercase tracking-wide text-foreground">
            {addon.name}
          </p>
          {addon.description && (
            <p className="font-[family-name:var(--font-montserrat)] text-xs text-muted mt-1">
              {addon.description}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <span
            className="font-[family-name:var(--font-montserrat)] text-lg font-bold tabular-nums"
            style={{ color: "var(--champagne)" }}
          >
            +${addon.price}
          </span>
          <span
            className="font-[family-name:var(--font-montserrat)] text-xs px-2 py-0.5 rounded-full text-muted"
            style={{ background: "rgb(var(--tint-rgb)/0.06)" }}
          >
            +{addon.durationMinutes} min
          </span>
        </div>
        <div
          className="w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 transition-all duration-150"
          style={{
            background: selected ? "linear-gradient(135deg, var(--accent), var(--accent-strong))" : "transparent",
            borderColor: selected ? "var(--accent)" : "rgb(var(--tint-rgb)/0.2)",
            borderRadius: "4px",
          }}
        >
          {selected && <Check className="text-background" size={12} strokeWidth={3} />}
        </div>
      </div>
    </button>
  );
}

function FormField({
  label,
  htmlFor,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="font-[family-name:var(--font-montserrat)] text-sm font-medium text-foreground"
      >
        {label}
        {required && <span className="text-accent ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

function ConfirmRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-start gap-4">
      <span className="font-[family-name:var(--font-montserrat)] text-sm text-muted flex-shrink-0">
        {label}
      </span>
      <span className="font-[family-name:var(--font-montserrat)] text-sm text-foreground text-right">
        {value}
      </span>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  muted,
  accent,
}: {
  label: string;
  value: string;
  muted?: boolean;
  accent?: boolean;
}) {
  return (
    <div className="flex justify-between items-center gap-2">
      <span
        className={`min-w-0 wrap-anywhere font-[family-name:var(--font-montserrat)] text-sm ${
          muted ? "text-muted/60" : accent ? "text-accent" : "text-muted"
        }`}
      >
        {label}
      </span>
      <span
        className={`flex-shrink-0 whitespace-nowrap font-[family-name:var(--font-montserrat)] text-sm font-semibold tabular-nums ${
          muted ? "text-muted/60" : accent ? "text-accent" : "text-foreground"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
