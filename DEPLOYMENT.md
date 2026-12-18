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

## Deploying from GitHub

`.github/workflows/deploy-cloudflare.yml` runs on every push to the
`cloudflare` branch. It skips until these repository secrets exist:

- `CLOUDFLARE_API_TOKEN`: account token with Workers Scripts Edit, D1 Edit,
  Workers R2 Storage Edit and Account Settings Read.
- `CLOUDFLARE_ACCOUNT_ID`
- `PAYLOAD_SECRET`: the old host's value if you still have it (it signs the
  unsubscribe links already sent), otherwise a new long random string.

Optional secrets, copied to the Worker when set: `NEXT_PUBLIC_SITE_URL`,
`RESEND_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL`, `MARKETING_EMAIL_FROM`,
`GOOGLE_CALENDAR_ID`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`,
`GOOGLE_OAUTH_REFRESH_TOKEN`, `GOOGLE_CALENDAR_CLIENT_EMAIL`,
`GOOGLE_CALENDAR_PRIVATE_KEY`.

Each run creates the D1 database and R2 bucket if they don't exist (R2 has
to be turned on in the dashboard first), runs migrations, seeds starter
content on a brand-new database, deploys, then sets the Worker's secrets.
The database id is filled into `wrangler.jsonc` during the run only.

After the first deploy, open `/admin` on the workers.dev address straight
away and create the owner account: until one exists, anyone who finds the
address can.

## Deploying from your own computer

```bash
npm ci
npx wrangler login
npx wrangler d1 create pasto-hair-db        # put the id in wrangler.jsonc locally, don't commit it
npx wrangler r2 bucket create pasto-hair-media
npx wrangler secret put PAYLOAD_SECRET      # and the others above
NODE_ENV=production npm run deploy
```

Test the production build locally in workerd first with `npm run preview`.

## Moving the data from the old host

The old tables and their migration history come over as they are, so the
import goes into an empty D1 database. The test deploys will already have
made one, so start by replacing it:

```bash
npx wrangler d1 delete pasto-hair-db
npx wrangler d1 create pasto-hair-db --update-config=false
```

1. Stop taking bookings for a few minutes, or pick a quiet hour.
2. Copy the SQLite file down from the old host.
3. Import the whole file (tables, data and Payload's migration history).
   D1 rejects the transaction and PRAGMA lines, so drop them:
   ```bash
   sqlite3 pasto.db .dump | grep -v -e '^BEGIN TRANSACTION' -e '^COMMIT' -e '^PRAGMA' > old.sql
   npx wrangler d1 execute pasto-hair-db --remote --file=old.sql
   ```
4. Run the migrations. Only the new Cloudflare one should run; it adds the R2
   key column to media and drops the unused focal point columns. The deploy
   workflow does this, or locally with the new id in `wrangler.jsonc`:
   ```bash
   NODE_ENV=production npm run deploy:database
   ```
5. Upload the media folder into R2 with the same file names:
   ```bash
   for f in media/*; do npx wrangler r2 object put "pasto-hair-media/$(basename "$f")" --file="$f" --remote; done
   ```
6. Re-run the deploy workflow (or `NODE_ENV=production npm run deploy:app`
   with the new id in your local `wrangler.jsonc`), then check the gallery, a
   booking and the admin on the workers.dev address.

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
