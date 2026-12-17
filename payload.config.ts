import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { sqliteD1Adapter } from "@payloadcms/db-d1-sqlite";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { r2Storage } from "@payloadcms/storage-r2";
import { type CloudflareContext, getCloudflareContext } from "@opennextjs/cloudflare";
import { buildConfig } from "payload";
import type { GetPlatformProxyOptions } from "wrangler";

import { Users } from "./collections/Users";
import { Media } from "./collections/Media";
import { Services } from "./collections/Services";
import { Addons } from "./collections/Addons";
import { Staff } from "./collections/Staff";
import { AvailabilityRules } from "./collections/AvailabilityRules";
import { BlockedDates } from "./collections/BlockedDates";
import { Bookings } from "./collections/Bookings";
import { GalleryItems } from "./collections/GalleryItems";
import { Testimonials } from "./collections/Testimonials";
import { PromoCodes } from "./collections/PromoCodes";
import { EmailOptOuts } from "./collections/EmailOptOuts";
import { Customers } from "./collections/Customers";
import { CustomerSessions } from "./collections/CustomerSessions";
import { CustomerLoginTokens } from "./collections/CustomerLoginTokens";
import { BusinessSettings } from "./globals/BusinessSettings";
import { BookingSettings } from "./globals/BookingSettings";
import { Theme } from "./globals/Theme";
import { Legal } from "./globals/Legal";
import { resendEmailAdapter } from "./src/lib/email/payloadAdapter";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

const realpath = (value: string) => {
  try {
    return fs.existsSync(value) ? fs.realpathSync(value) : undefined;
  } catch {
    return undefined;
  }
};

// Payload CLI (migrate, generate:types) and `next build` get bindings from wrangler.
const isCLI = process.argv.some((value) => {
  const resolved = realpath(value);
  if (!resolved) return false;
  return (
    resolved.endsWith(path.join("payload", "bin.js")) ||
    resolved.endsWith(path.join("next", "dist", "bin", "next"))
  );
});
const isProduction = process.env.NODE_ENV === "production";

// pino-pretty doesn't run on Workers, so production logs are plain JSON lines.
const createLog =
  (level: string, fn: typeof console.log) => (objOrMsg: object | string, msg?: string) => {
    if (typeof objOrMsg === "string") {
      fn(JSON.stringify({ level, msg: objOrMsg }));
    } else {
      fn(JSON.stringify({ level, ...objOrMsg, msg: msg ?? (objOrMsg as { msg?: string }).msg }));
    }
  };

const cloudflareLogger = {
  level: process.env.PAYLOAD_LOG_LEVEL || "info",
  trace: createLog("trace", console.debug),
  debug: createLog("debug", console.debug),
  info: createLog("info", console.log),
  warn: createLog("warn", console.warn),
  error: createLog("error", console.error),
  fatal: createLog("fatal", console.error),
  silent: () => {},
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

// Node scripts (seed, promo email) also get bindings from wrangler; with
// NODE_ENV=production those are the remote D1 and R2.
const onWorkers =
  typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

const cloudflare =
  onWorkers && isProduction && !isCLI
    ? await getCloudflareContext({ async: true })
    : await getCloudflareContextFromWrangler();

export default buildConfig({
  // Cloudflare Workers rejects PBKDF2 above 100k iterations; Payload's default is 600k.
  auth: { passwordHashIterations: 100000 },
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Users, Media, Services, Addons, Staff, AvailabilityRules, BlockedDates, Bookings, GalleryItems, Testimonials, PromoCodes, Customers, CustomerSessions, CustomerLoginTokens, EmailOptOuts],
  globals: [BusinessSettings, BookingSettings, Theme, Legal],
  editor: lexicalEditor(),
  email: resendEmailAdapter,
  secret: process.env.PAYLOAD_SECRET || "",
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: sqliteD1Adapter({ binding: cloudflare.env.D1 }),
  logger: isProduction ? cloudflareLogger : undefined,
  plugins: [
    r2Storage({
      bucket: cloudflare.env.R2,
      collections: { media: true },
    }),
  ],
});

// Adapted from @opennextjs/cloudflare's getCloudflareContext; the string trick
// keeps wrangler out of the Worker bundle.
function getCloudflareContextFromWrangler(): Promise<CloudflareContext> {
  return import(/* webpackIgnore: true */ `${"__wrangler".replaceAll("_", "")}`).then(
    ({ getPlatformProxy }) =>
      getPlatformProxy({
        environment: process.env.CLOUDFLARE_ENV,
        // CLOUDFLARE_LOCAL_BINDINGS=1 builds against local D1/R2, without a Cloudflare login.
        remoteBindings: isProduction && process.env.CLOUDFLARE_LOCAL_BINDINGS !== "1",
      } satisfies GetPlatformProxyOptions),
  );
}
