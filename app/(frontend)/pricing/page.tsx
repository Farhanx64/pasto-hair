import { PageHeading } from "@/components/ui/PageHeading";
import { ServiceMenu } from "@/components/ui/ServiceMenu";
import { ActionLink } from "@/components/ui/ActionLink";
import type { Metadata } from "next";
import { Clock, Layers, Plus } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { PageWrapper } from "@/components/layout/PageWrapper";
import { getPayload } from "payload";
import config from "@payload-config";
import {
  describeEveningTiers,
  describeWeekendSurcharge,
  normalizeEveningTiers,
  normalizeWeekendSurcharge,
} from "@/src/lib/booking/pricing";
import type { Service, Addon, BookingSetting } from "@/payload-types";
import { addonServiceIds } from "@/src/lib/booking/addons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing — Pasto Hair",
  description:
    "Transparent pricing for premium barbershop services. No hidden fees — just sharp cuts.",
};

async function getPricingData() {
  try {
    const payload = await getPayload({ config });
    const [servicesResult, addonsResult, bookingSettings] = await Promise.all([
      payload.find({
        collection: "services",
        where: { active: { equals: true } },
        sort: "sortOrder",
        limit: 100,
      }),
      payload.find({
        collection: "addons",
        where: { active: { equals: true } },
        limit: 100,
      }),
      payload.findGlobal({ slug: "booking-settings" }),
    ]);
    return {
      services: servicesResult.docs,
      addons: addonsResult.docs,
      bookingSettings,
    };
  } catch {
    return {
      services: [] as Service[],
      addons: [] as Addon[],
      bookingSettings: null as BookingSetting | null,
    };
  }
}

export default async function PricingPage() {
  const { services, addons, bookingSettings } = await getPricingData();

  const eveningTiers = normalizeEveningTiers(
    bookingSettings?.eveningSurchargeTiers,
  );
  const eveningRates = describeEveningTiers(eveningTiers);
  const weekendRates = describeWeekendSurcharge(
    eveningTiers,
    normalizeWeekendSurcharge(
      bookingSettings?.weekendSurchargeDays,
      bookingSettings?.weekendSurchargeMultiplier,
    ),
  );

  const s =
    (bookingSettings as
      | (typeof bookingSettings & {
          multiServiceDiscountEnabled?: boolean | null;
          discountTier2Percent?: number | null;
          discountTier3Percent?: number | null;
        })
      | null) ?? null;
  const discountEnabled = s?.multiServiceDiscountEnabled ?? true;
  const tier2 = s?.discountTier2Percent ?? 10;
  const tier3 = s?.discountTier3Percent ?? 15;

  return (
    <PageWrapper className="flex flex-col min-h-screen">
      <div className="site-container inner-page">
        <PageHeading number="01" eyebrow="Services & rates" title="The menu.">
          <p>
            Your look, your lineup. Choose a service, make it yours with
            add-ons, and pick your time.
          </p>
        </PageHeading>
        <div className="menu-layout">
          <section aria-label="Services">
            <ServiceMenu services={services} />
          </section>
          <aside
            className="menu-aside"
            aria-label="Add-ons and pricing details"
          >
            {addons.length > 0 && (
              <section className="menu-note">
                <h2>
                  <Plus size={20} aria-hidden="true" />
                  The extras
                </h2>
                <ul>
                  {addons.map((addon) => (
                    <li key={addon.id} className="addon-row">
                      <span>
                        {addon.name}
                        <small>
                          +{addon.durationMinutes} min
                          {addonServiceIds(addon).length > 0 &&
                            ` · with ${services
                              .filter((svc) => addonServiceIds(addon).includes(svc.id))
                              .map((svc) => svc.name)
                              .join(", ")}`}
                        </small>
                      </span>
                      <strong>+${addon.price}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(eveningRates || weekendRates) && (
              <section className="menu-note">
                <h2>
                  <Clock size={20} aria-hidden="true" />
                  After hours
                </h2>
                <p>
                  {eveningRates &&
                    `Evening rates: ${eveningRates}, based on your start time.`}{" "}
                  {weekendRates && `${weekendRates}.`}
                </p>
              </section>
            )}
            {discountEnabled && (
              <section className="menu-note">
                <h2>
                  <Layers size={20} aria-hidden="true" />
                  Stack & save
                </h2>
                <p>
                  Book two services and take <strong>{tier2}% off</strong>, or
                  three or more for <strong>{tier3}% off</strong>. The discount
                  applies to services before any evening rate.
                </p>
              </section>
            )}
            <div className="menu-note">
              <span className="section-kicker">YOUR NEXT FRESH START</span>
              <p className="mb-5">
                Your full total is shown before you confirm. No account needed
                to book.
              </p>
              <ActionLink href="/booking" className="w-full">
                Find your time
              </ActionLink>
            </div>
          </aside>
        </div>
      </div>
      <Footer />
    </PageWrapper>
  );
}
