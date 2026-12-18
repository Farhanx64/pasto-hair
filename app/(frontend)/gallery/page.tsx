import { PageHeading } from "@/components/ui/PageHeading";
import { GalleryTile } from "@/components/ui/GalleryTile";
import { Barcode } from "@/components/ui/Brand";
import { ActionLink } from "@/components/ui/ActionLink";
import type { Metadata } from "next";
import { Scissors } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { PageWrapper } from "@/components/layout/PageWrapper";
import { getPayload } from "payload";
import config from "@payload-config";
import type { GalleryItem, Media } from "@/payload-types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gallery — Pasto Hair",
  description:
    "Gallery of cuts, fades, and styles by Pasto Hair. Premium barbershop in New York.",
};

async function getGalleryItems() {
  try {
    const payload = await getPayload({ config });
    const result = await payload.find({
      collection: "gallery-items",
      where: { active: { equals: true } },
      sort: "sortOrder",
      limit: 100,
    });
    return result.docs;
  } catch {
    return [] as GalleryItem[];
  }
}

/** Only tiles with a populated media object (and a usable url) can render. */
function hasImage(item: GalleryItem): item is GalleryItem & { image: Media } {
  return (
    !!item.image &&
    typeof item.image === "object" &&
    typeof item.image.url === "string"
  );
}

export default async function GalleryPage() {
  const items = await getGalleryItems();
  const tiles = items.filter(hasImage);

  return (
    <PageWrapper className="flex flex-col min-h-screen">
      <div className="site-container inner-page">
        <PageHeading number="02" eyebrow="The cuts" title="Fresh work.">
          <p>
            Fades, tapers, and clean line-ups. Straight from the chair, ready
            for the street.
          </p>
        </PageHeading>
        {tiles.length ? (
          <div className="gallery-grid">
            {tiles.map((item, i) => (
              <GalleryTile key={item.id} item={item} index={i} />
            ))}
          </div>
        ) : (
          <div className="gallery-coming">
            <Scissors size={44} aria-hidden="true" />
            <div>
              <h2 className="section-title !text-3xl">
                The next cut is coming.
              </h2>
              <p>
                We’re curating the gallery. Fresh work from the shop will land
                here soon.
              </p>
            </div>
            <ActionLink href="/booking">Be next in the chair</ActionLink>
          </div>
        )}
        <div className="gallery-endnote">
          <span>YOUR LOOK. OUR ATTENTION TO DETAIL.</span>
          <Barcode />
        </div>
      </div>
      <Footer />
    </PageWrapper>
  );
}
