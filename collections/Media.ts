import type { CollectionConfig } from "payload";

// Files live in the R2 bucket bound as R2 (see payload.config.ts).
export const Media: CollectionConfig = {
  slug: "media",
  access: {
    read: () => true,
  },
  upload: {
    mimeTypes: ["image/*", "video/*"],
    // Need sharp, which can't run on Workers.
    crop: false,
    focalPoint: false,
  },
  fields: [
    {
      name: "alt",
      type: "text",
    },
  ],
};
