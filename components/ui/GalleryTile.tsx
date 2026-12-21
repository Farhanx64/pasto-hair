import Image from "next/image";
import type { GalleryItem, Media } from "@/payload-types";

export function GalleryTile({
  item,
  index = 0,
}: {
  item: GalleryItem & { image: Media };
  index?: number;
}) {
  const tags = (item.styleTags ?? []).map((t) => t.tag).filter(Boolean);
  return (
    <figure className="gallery-tile">
      <div className="gallery-photo">
        <Image
          src={item.image.url!}
          alt={item.image.alt || item.title || "A haircut by Pasto Hair"}
          fill
          sizes="(min-width: 1000px) 33vw, (min-width: 600px) 50vw, 100vw"
          className="object-cover"
        />
        <span className="photo-index" aria-hidden="true">
          PH / {String(index + 1).padStart(2, "0")}
        </span>
        {item.type === "before-after" && (
          <span className="photo-badge">Before / After</span>
        )}
      </div>
      <figcaption>
        <div>
          <h3>{item.title || "From the chair"}</h3>
          {item.caption && <p>{item.caption}</p>}
        </div>
        {tags.length > 0 && (
          <div className="photo-tags">
            {tags.map((tag, i) => (
              <span key={i}>{tag}</span>
            ))}
          </div>
        )}
      </figcaption>
    </figure>
  );
}
