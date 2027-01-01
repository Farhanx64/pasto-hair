/* THIS FILE WAS GENERATED FOR PAYLOAD — modeled on the official blank template */
import config from "@payload-config";
import "@payloadcms/next/css";
import {
  REST_DELETE,
  REST_GET,
  REST_OPTIONS,
  REST_PATCH,
  REST_POST,
  REST_PUT,
} from "@payloadcms/next/routes";
import { getPayload } from "payload";

import { checkRateLimit, getClientIp } from "@/src/lib/booking/rate-limit";
import { sharedLimitAllows, tooMany } from "@/src/lib/security/shared-limit";

type Handler = ReturnType<typeof REST_GET>;

const restGet = REST_GET(config);
const restPost = REST_POST(config);

// Password guessing and reset-email flooding. 10 tries per 15 minutes per IP
// in this isolate, and 10 a minute across the location via RATE_LIMITER.
const THROTTLED_POSTS = new Set([
  "users/login",
  "users/forgot-password",
  "users/reset-password",
  "users/first-register",
]);
const AUTH_LIMIT_MAX = 10;
const AUTH_LIMIT_WINDOW_MS = 15 * 60_000;

// /api/access lists every collection, global and field with what a visitor may
// do with it. Signed-out visitors get only that they can't use the admin.
const SIGNED_OUT_ACCESS = { canAccessAdmin: false, collections: {}, globals: {} };

async function slugPath(args: Parameters<Handler>[1]): Promise<string> {
  const { slug } = await args.params;
  return (slug ?? []).join("/");
}

export const GET: Handler = async (request, args) => {
  if ((await slugPath(args)) === "access") {
    const payload = await getPayload({ config });
    const { user } = await payload.auth({ headers: request.headers });
    if (!user) return Response.json(SIGNED_OUT_ACCESS);
  }
  return restGet(request, args);
};

export const POST: Handler = async (request, args) => {
  const path = await slugPath(args);
  if (THROTTLED_POSTS.has(path)) {
    const ip = getClientIp(request);
    const local = checkRateLimit(`auth:${ip}`, AUTH_LIMIT_MAX, AUTH_LIMIT_WINDOW_MS);
    if (!local.allowed) {
      return tooMany("Too many attempts. Please wait a few minutes and try again.", local.retryAfterSeconds);
    }
    if (!(await sharedLimitAllows(`auth:${ip}`))) {
      return tooMany("Too many attempts. Please wait a minute and try again.");
    }
  }
  return restPost(request, args);
};

export const DELETE = REST_DELETE(config);
export const PATCH = REST_PATCH(config);
export const PUT = REST_PUT(config);
export const OPTIONS = REST_OPTIONS(config);
