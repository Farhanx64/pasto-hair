import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Scissors, Moon, Sparkles, Star } from "lucide-react";
import { ActionLink } from "@/components/ui/ActionLink";
import { Brand, Barcode } from "@/components/ui/Brand";
import { HeroReel } from "@/components/ui/HeroReel";
import { ServiceMenu } from "@/components/ui/ServiceMenu";
import { GalleryTile } from "@/components/ui/GalleryTile";
import { Reveal } from "@/components/ui/Reveal";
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
import type {
  Service,
  BookingSetting,
  Testimonial,
  GalleryItem,
  Media,
} from "@/payload-types";

export const dynamic = "force-dynamic";

async function getHomeData() {
  try {
    const payload = await getPayload({ config });
    const [servicesResult, testimonialsResult, galleryResult, bookingSettings] =
      await Promise.all([
        payload.find({
          collection: "services",
          where: { active: { equals: true } },
          sort: "sortOrder",
          limit: 4,
        }),
        payload.find({
          collection: "testimonials",
          where: { active: { equals: true } },
          sort: "sortOrder",
          limit: 3,
        }),
        payload.find({
          collection: "gallery-items",
          where: { active: { equals: true } },
          sort: "sortOrder",
          limit: 6,
        }),
        payload.findGlobal({ slug: "booking-settings" }),
      ]);
    return {
      services: servicesResult.docs,
      testimonials: testimonialsResult.docs,
      galleryItems: galleryResult.docs,
      bookingSettings,
    };
  } catch {
    return {
      services: [] as Service[],
      testimonials: [] as Testimonial[],
      galleryItems: [] as GalleryItem[],
      bookingSettings: null as BookingSetting | null,
    };
  }
}

export default async function HomePage() {
  const { services, testimonials, galleryItems, bookingSettings } =
    await getHomeData();
  const tiers = normalizeEveningTiers(bookingSettings?.eveningSurchargeTiers);
  const evening = describeEveningTiers(tiers);
  const weekend = describeWeekendSurcharge(
    tiers,
    normalizeWeekendSurcharge(
      bookingSettings?.weekendSurchargeDays,
      bookingSettings?.weekendSurchargeMultiplier,
    ),
  );
  const photos = galleryItems.filter(
    (item): item is GalleryItem & { image: Media } =>
      typeof item.image === "object" &&
      item.image !== null &&
      typeof item.image.url === "string",
  );

  return (
    <PageWrapper className="home-page">
      <section
        className="hero-section site-container"
        aria-labelledby="hero-title"
      >
        <div className="section-meta">
          <span>THE CUT. THE CULTURE. THE CONFIDENCE.</span>
          <span className="hero-edition">PASTO / VOL. 01</span>
        </div>
        <h1 id="hero-title" className="hero-wordmark">
          <Brand />
        </h1>
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="sticker sticker-outline">
              <Scissors size={16} aria-hidden="true" /> FRESH CUTS. NO
              SHORTCUTS.
            </span>
            <h2>
              Your hair.
              <br />
              Your rules<span className="accent-dot">.</span>
            </h2>
            <p>
              A clean fade. A new shape. Your signature look. Come through, take
              a seat, leave with presence.
            </p>
            <div className="hero-actions">
              <ActionLink href="/booking">Book a cut</ActionLink>
              <Link className="text-link" href="/pricing">
                Explore the menu <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <div className="hero-footnote">
              <Barcode />
              <span>
                PRECISION IN THE CHAIR.
                <br />
                CONFIDENCE EVERYWHERE.
              </span>
            </div>
          </div>
          <figure className="cover-frame">
            <Image
              src="/hero-poster.jpg"
              alt="A fresh cut at Pasto Hair"
              fill
              sizes="(min-width: 800px) 60vw, 100vw"
              preload
              className="cover-photo"
            />
            <div className="cover-corner" aria-hidden="true">
              P/H
              <br />
              ORIGINAL
            </div>
            <span className="cover-sticker" aria-hidden="true">
              LOOK GOOD.
              <br />
              FEEL GOOD.
              <Star size={22} fill="currentColor" />
            </span>
            <figcaption>
              <span>THE PASTO STANDARD</span>
              <ArrowUpRight size={24} aria-hidden="true" />
            </figcaption>
          </figure>
        </div>
      </section>

      <div className="brand-strip" aria-hidden="true">
        <span>STAY SHARP</span>
        <Star />
        <span>STAY YOU</span>
        <Star />
        <span>PASTO.HAIR</span>
        <Star />
        <span>STAY SHARP</span>
        <Star />
        <span>STAY YOU</span>
      </div>

      <section className="site-container site-section">
        <div className="section-head">
          <div>
            <span className="section-kicker">01 / THE MENU</span>
            <h2 className="section-title">
              Pick your
              <br />
              <span>next look.</span>
            </h2>
          </div>
          <ActionLink href="/pricing" secondary>
            All services & rates
          </ActionLink>
        </div>
        <ServiceMenu services={services} />
        {(evening || weekend) && (
          <p className="rate-note">
            {evening && `Evening rates: ${evening}.`} {weekend && `${weekend}.`}
          </p>
        )}
      </section>

      <section className="shop-section site-section">
        <div className="site-container shop-grid">
          <HeroReel />
          <div className="shop-copy">
            <span className="section-kicker">02 / IN THE CHAIR</span>
            <h2 className="section-title">
              It’s more
              <br />
              than a <span>cut.</span>
            </h2>
            <p>
              It’s the detail in the blend. The finish on the line-up. That last
              look in the mirror before you head out.
            </p>
            <div className="shop-values">
              {[
                {
                  Icon: Scissors,
                  title: "Detail is the standard.",
                  text: "Precise cuts, clean lines, and a finish that feels like you.",
                },
                {
                  Icon: Moon,
                  title: "Make time for yourself.",
                  text: "Choose from the available appointments, including evening slots.",
                },
                {
                  Icon: Sparkles,
                  title: "Leave with presence.",
                  text: "From a fresh fade to a full reset. Your look, considered.",
                },
              ].map(({ Icon, title, text }) => (
                <div key={title}>
                  <Icon size={22} aria-hidden="true" />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </div>
              ))}
            </div>
            <Link href="/booking" className="text-link">
              Your chair is calling{" "}
              <ArrowUpRight size={20} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="site-container site-section">
        <div className="section-head">
          <div>
            <span className="section-kicker">03 / THE CUTS</span>
            <h2 className="section-title">
              Proof is in
              <br />
              <span>the finish.</span>
            </h2>
          </div>
          <ActionLink href="/gallery" secondary>
            See the gallery
          </ActionLink>
        </div>
        {photos.length ? (
          <div className="gallery-grid home-gallery">
            {photos.slice(0, 3).map((item, index) => (
              <GalleryTile key={item.id} item={item} index={index} />
            ))}
          </div>
        ) : (
          <div className="gallery-coming">
            <Scissors size={42} aria-hidden="true" />
            <div>
              <h3>Fresh out of the chair.</h3>
              <p>
                New cuts are being added to the gallery. Yours could be next.
              </p>
            </div>
            <ActionLink href="/booking" secondary>
              Make it yours
            </ActionLink>
          </div>
        )}
      </section>

      {testimonials.length > 0 && (
        <section className="reviews-section site-section">
          <div className="site-container">
            <div className="section-head">
              <div>
                <span className="section-kicker">04 / WORD FROM THE CHAIR</span>
                <h2 className="section-title">
                  Good cuts.
                  <br />
                  <span>Good company.</span>
                </h2>
              </div>
            </div>
            <div className="reviews-grid">
              {testimonials.map((review, i) => (
                <Reveal key={review.id} delay={i * 0.05}>
                  <figure className="review">
                    <span aria-hidden="true" className="quote-mark">
                      “
                    </span>
                    <blockquote>{review.quote}</blockquote>
                    <figcaption>
                      {review.customerName}
                      <span>PASTO CLIENT</span>
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}
      <Footer />
    </PageWrapper>
  );
}
