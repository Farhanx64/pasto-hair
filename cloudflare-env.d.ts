// Bindings from wrangler.jsonc. Kept by hand instead of `wrangler types`:
// Workers' runtime types make Response.json() return unknown, which the
// browser code here doesn't expect. Update this when bindings change.
interface CloudflareEnv {
  D1: import("@payloadcms/db-d1-sqlite").SQLiteAdapterArgs["binding"];
  R2: Parameters<typeof import("@payloadcms/storage-r2").r2Storage>[0]["bucket"];
  ASSETS: { fetch: typeof fetch };
  RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}
