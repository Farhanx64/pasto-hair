#!/usr/bin/env bash
#
# Promo announcement to past clients. Run from a checkout on your own machine,
# after `npx wrangler login`. It reads the live D1 database through wrangler.
#
#   scripts/promo-email.sh count     CODE1 CODE2
#   scripts/promo-email.sh test  you@example.com CODE1 CODE2
#   scripts/promo-email.sh send-all  CODE1 CODE2
#
# Loads .env (parsed, not sourced), then runs scripts/send-promo-email.ts.
#
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

[[ -f .env ]] || { echo ".env missing" >&2; exit 1; }
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
  [[ "$line" != *=* ]] && continue
  key="${line%%=*}"
  val="${line#*=}"
  key="${key#"${key%%[![:space:]]*}"}"
  key="${key%"${key##*[![:space:]]}"}"
  [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
  if [[ ${#val} -ge 2 && "$val" == \"*\" ]] || [[ ${#val} -ge 2 && "$val" == \'*\' ]]; then
    val="${val:1:${#val}-2}"
  fi
  export "$key=$val"
done < .env

# production: no dev schema push, and wrangler hands over the remote D1/R2. react-server: the
# email templates import "server-only" (see scripts/preview-emails.ts).
NODE_ENV=production npx tsx --conditions=react-server scripts/send-promo-email.ts "$@"
