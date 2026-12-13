# Pasto Hair — Cloudflare deployment

The site runs as one Cloudflare Worker built with
[OpenNext](https://opennext.js.org/cloudflare). Payload stores its data in a
D1 database (binding `D1`) and uploads in an R2 bucket (binding `R2`). Both
bindings are declared in `wrangler.jsonc`.

> This repository is public. Keep account ids, tokens, secrets and personal
> email addresses out of it. Secrets go in Cloudflare, not in git.

## Plan

The Worker starts on Workers Free. Free allows 10 ms of CPU per request. If
pages or the admin fail with error 1102 (CPU limit), move the account to
Workers Paid ($5/month, 30 s CPU). Nothing else in the code changes.

## One-time setup

```bash
npm ci
npx wrangler login
npx wrangler d1 create pasto-hair-db        # copy database_id into wrangler.jsonc
npx wrangler r2 bucket create pasto-hair-media
```

Secrets (one at a time, each prompts for the value):

```bash
npx wrangler secret put PAYLOAD_SECRET      # same value as the old host
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put GOOGLE_CALENDAR_ID
npx wrangler secret put GOOGLE_OAUTH_CLIENT_ID
npx wrangler secret put GOOGLE_OAUTH_CLIENT_SECRET
npx wrangler secret put GOOGLE_OAUTH_REFRESH_TOKEN
npx wrangler secret put EMAIL_FROM
npx wrangler secret put OWNER_EMAIL
npx wrangler secret put MARKETING_EMAIL_FROM
npx wrangler secret put NEXT_PUBLIC_SITE_URL
```

## Deploy

From a machine signed in with `wrangler login`:

```bash
NODE_ENV=production npm run deploy
```

That runs Payload migrations against the remote D1 database, then builds
and uploads the Worker. The GitHub workflow `Deploy to Cloudflare` does the
same; it needs the repository secrets `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`.

Test the production build locally in workerd first with `npm run preview`.

## Moving the data from the old host

Do this on the new, empty D1 database before the first deploy, so the old
tables and their migration history come over as they are.

1. Stop taking bookings for a few minutes, or pick a quiet hour.
2. Copy the SQLite file down from the old host.
3. Import the whole file (tables, data and Payload's migration history).
   D1 rejects the transaction and PRAGMA lines, so drop them:
   ```bash
   sqlite3 pasto.db .dump | grep -v -e '^BEGIN TRANSACTION' -e '^COMMIT' -e '^PRAGMA' > old.sql
   npx wrangler d1 execute pasto-hair-db --remote --file=old.sql
   ```
4. Run the migrations. Only the new Cloudflare one should run; it adds the R2
   key column to media and drops the unused focal point columns:
   ```bash
   NODE_ENV=production npm run deploy:database
   ```
5. Upload the media folder into R2 with the same file names:
   ```bash
   for f in media/*; do npx wrangler r2 object put "pasto-hair-media/$(basename "$f")" --file="$f" --remote; done
   ```
6. Deploy (`NODE_ENV=production npm run deploy:app`), then open the
   workers.dev address and check the gallery, a booking and the admin.

## Building or previewing without a Cloudflare login

Builds and scripts use the remote D1 and R2 when `NODE_ENV=production`. Set
`CLOUDFLARE_LOCAL_BINDINGS=1` to use local copies instead, for example:

```bash
CLOUDFLARE_LOCAL_BINDINGS=1 NODE_ENV=production PAYLOAD_SECRET=dev npx payload migrate
CLOUDFLARE_LOCAL_BINDINGS=1 npx opennextjs-cloudflare build
npx wrangler dev --local
```

## Going live

Point pasto.hair at Cloudflare (nameserver change at the registrar), then add
the custom domain to the Worker. Keep the old host running until a real
booking has gone through on Cloudflare. Rollback is pointing DNS back.

## Things that differ from the old host

- No sharp: uploads are stored as-is, with no crops or focal points.
- `next/image` serves images unoptimized.
- Emails are sent after the response with `after()`, so the Worker keeps
  running until they finish.
- The booking rate limiter is in memory per Worker instance, so it is weaker
  than before. A Cloudflare rate limiting rule on `/api/book` covers it.

## Google Calendar

The calendar code calls the REST API with `fetch`. It prefers OAuth as the
calendar owner (`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`,
`GOOGLE_OAUTH_REFRESH_TOKEN`), because only that can invite the client to the
event on a personal calendar. A service account (`GOOGLE_CALENDAR_CLIENT_EMAIL`,
`GOOGLE_CALENDAR_PRIVATE_KEY`) still works as a fallback, without invites.
When none are set, availability shows no busy blocks and events are skipped.

## Resend

- `RESEND_API_KEY`: API key with sending access.
- `EMAIL_FROM`: the sender, on the domain verified in Resend.
- `OWNER_EMAIL`: where new-booking alerts land. If unset, alerts go to
  `EMAIL_FROM`, which nobody reads.
- `MARKETING_EMAIL_FROM`: promo sender on its own verified subdomain.

A missing key or sender makes the emails log to the console instead of
sending, and bookings still succeed. Confirm with a real test booking.
