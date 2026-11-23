#!/bin/bash
# My care phase B spike: applies the migrations to a fresh local D1, starts the local Worker,
# runs the harness and stops the Worker. Heavy, so run it through the guard, from the
# repository root, after `npm ci` and `node scripts/gen-auth-sql.mjs` in this folder:
#   GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash spike/care-auth/run.sh
# Local only: no Cloudflare credential is read or passed, Wrangler sends no metrics, and
# nothing deploys. Wrangler comes from the npx cache, pinned as HANDOVER's lines pin it.
set -euo pipefail
cd "$(dirname "$0")"
. ~/.nvm/nvm.sh >/dev/null && nvm use 22.23.4 >/dev/null
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_API_BASE_URL \
  CF_API_TOKEN CF_API_KEY CF_EMAIL CF_ACCOUNT_ID CF_API_BASE_URL
export WRANGLER_SEND_METRICS=false WRANGLER_SEND_ERROR_REPORTS=false
# The cached Wrangler 4.151.3 if npx has it, so nothing is downloaded; else npx, which then
# refuses (--no) rather than install.
W=(npx --no wrangler@4.151.3)
for dir in ~/.npm/_npx/*/node_modules/wrangler; do
  if [ -f "$dir/bin/wrangler.js" ] && grep -q '"version": "4.151.3"' "$dir/package.json"; then
    W=(node "$dir/bin/wrangler.js")
    break
  fi
done

[ -d node_modules/better-auth ] || { echo "spike: run npm ci in spike/care-auth first" >&2; exit 3; }
[ -f migrations/0001_auth.sql ] || { echo "spike: run node scripts/gen-auth-sql.mjs first" >&2; exit 3; }
[ -f .dev.vars ] || cp .dev.vars.example .dev.vars
if lsof -nP -iTCP:8790 -sTCP:LISTEN >/dev/null 2>&1 || lsof -nP -iTCP:9239 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "spike: port 8790 or 9239 is in use; stop that first" >&2
  exit 5
fi

STAMP=$(date +%Y%m%d-%H%M%S)
STATE=".wrangler/runs/$STAMP"
LOG="results/wrangler-$STAMP.log"
mkdir -p results "$STATE"

echo "spike: $(date) applying migrations to a fresh local D1 ($STATE)"
"${W[@]}" d1 migrations apply tbph-care-spike --local --persist-to "$STATE" </dev/null >>"$LOG" 2>&1

echo "spike: $(date) starting the local Worker"
"${W[@]}" dev --persist-to "$STATE" --ip 127.0.0.1 --port 8790 --inspector-port 9239 --log-level warn </dev/null >>"$LOG" 2>&1 &
WRANGLER=$!

descendants() {
  local child
  for child in $(pgrep -P "$1" || true); do
    echo "$child"
    descendants "$child"
  done
}
stop() {
  local pids
  pids="$WRANGLER $(descendants "$WRANGLER" | tr '\n' ' ')"
  kill -TERM $pids 2>/dev/null || true
  sleep 2
  kill -KILL $pids 2>/dev/null || true
  echo "spike: $(date) Worker stopped"
}
trap stop EXIT

for _ in $(seq 1 90); do
  curl -fsS -o /dev/null http://127.0.0.1:8790/api/v1/health 2>/dev/null && break
  sleep 1
done
curl -fsS -o /dev/null http://127.0.0.1:8790/api/v1/health || { echo "spike: the Worker didn't answer; see spike/care-auth/$LOG" >&2; exit 4; }

# Wrangler runs two workerd processes: its proxy (the one on port 8790) and the Worker's own.
# Only the second does the Worker's work, so the harness sums the CPU of every workerd under
# Wrangler. The proxy's share wasn't measured per request (one ps tick over six requests in
# JR's diagnostic), so the sum errs high by an unknown, small amount.
WORKERD=""
for pid in $(descendants "$WRANGLER"); do
  [ "$(basename "$(ps -o comm= -p "$pid" 2>/dev/null)")" = workerd ] && WORKERD="${WORKERD:+$WORKERD,}$pid"
done
[ -n "$WORKERD" ] || { echo "spike: no workerd under Wrangler, so CPU can't be measured; see spike/care-auth/$LOG" >&2; exit 6; }
ESBUILD=$(ls ~/.npm/_npx/*/node_modules/esbuild/bin/esbuild 2>/dev/null | head -1 || true)

echo "spike: $(date) harness (workerd pid ${WORKERD:-not found})"
node scripts/harness.mjs --base http://127.0.0.1:8790 --workerd-pid "$WORKERD" --esbuild "$ESBUILD"
echo "spike: $(date) done"
