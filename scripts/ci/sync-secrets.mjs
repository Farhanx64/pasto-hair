// Copies the Worker's runtime settings from GitHub secrets to Cloudflare.
// Empty ones are skipped, so a setting added in the dashboard isn't erased.
import { execFileSync } from "node:child_process";

const NAMES = [
  "PAYLOAD_SECRET",
  "NEXT_PUBLIC_SITE_URL",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "OWNER_EMAIL",
  "MARKETING_EMAIL_FROM",
  "GOOGLE_CALENDAR_ID",
  "GOOGLE_OAUTH_CLIENT_ID",
  "GOOGLE_OAUTH_CLIENT_SECRET",
  "GOOGLE_OAUTH_REFRESH_TOKEN",
  "GOOGLE_CALENDAR_CLIENT_EMAIL",
  "GOOGLE_CALENDAR_PRIVATE_KEY",
];

const secrets = Object.fromEntries(
  NAMES.filter((name) => process.env[name]).map((name) => [name, process.env[name]]),
);
console.log(`Setting ${Object.keys(secrets).join(", ")}`);
execFileSync("npx", ["wrangler", "secret", "bulk"], {
  input: JSON.stringify(secrets),
  stdio: ["pipe", "inherit", "inherit"],
});
