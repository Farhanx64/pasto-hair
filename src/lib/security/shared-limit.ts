import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Cloudflare's rate limiting binding (RATE_LIMITER in wrangler.jsonc), shared
 * across isolates at a location. The in-memory limiter only sees one isolate,
 * so a script spread over several slips past it. Allows the request when the
 * binding is missing, as in tests and local runs.
 */
export async function sharedLimitAllows(key: string): Promise<boolean> {
  let limiter: CloudflareEnv["RATE_LIMITER"];
  try {
    limiter = getCloudflareContext().env.RATE_LIMITER;
  } catch {
    return true;
  }
  if (!limiter) return true;
  try {
    return (await limiter.limit({ key })).success;
  } catch (err) {
    console.error("[rate-limit] binding failed:", err);
    return true;
  }
}

export function tooMany(message: string, retryAfterSeconds = 60): Response {
  return Response.json(
    { success: false, valid: false, message, errors: [{ message }] },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}
