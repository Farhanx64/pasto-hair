import type { CollectionConfig } from "payload";

export const Users: CollectionConfig = {
  slug: "users",
  admin: {
    useAsTitle: "email",
  },
  auth: {
    forgotPassword: {
      // Without serverURL, Payload's default link is relative and unusable in an email.
      generateEmailSubject: () => "Reset your Pasto Hair admin password",
      generateEmailHTML: (args) => {
        const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://pasto.hair").replace(/\/$/, "");
        const url = `${site}/admin/reset/${args?.token ?? ""}`;
        return `<p>Someone asked to reset the password for your Pasto Hair admin account.</p>
<p><a href="${url}">Choose a new password</a></p>
<p>The link works for one hour. If you didn't ask for this, ignore this email.</p>`;
      },
    },
  },
  fields: [
    {
      name: "name",
      type: "text",
    },
  ],
};
