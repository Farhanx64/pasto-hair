import type { CollectionConfig } from "payload";

export const Addons: CollectionConfig = {
  slug: "addons",
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "price", "durationMinutes", "active"],
  },
  access: {
    // Public read so the booking page can list add-ons without auth.
    // Create/update/delete remain admin-only (Payload default).
    read: () => true,
  },
  fields: [
    {
      name: "id",
      type: "text",
      unique: true,
    },
    {
      name: "name",
      type: "text",
      required: true,
    },
    {
      name: "price",
      type: "number",
      required: true,
    },
    {
      name: "durationMinutes",
      type: "number",
      required: true,
    },
    {
      name: "active",
      type: "checkbox",
      defaultValue: true,
    },
    {
      name: "description",
      type: "textarea",
    },
    {
      name: "services",
      type: "relationship",
      relationTo: "services",
      hasMany: true,
      admin: {
        description: "Only offer this add-on with these services. Leave empty to offer it with every service.",
      },
    },
  ],
};
