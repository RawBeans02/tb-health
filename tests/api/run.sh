#!/bin/bash
# My care's API tests (MY-CARE-PLAN 8.2). The real Worker (worker/index.ts) runs on the cached
# Wrangler with a fresh local D1: migrations 0001 to 0007 and a seeded admin
# (scripts/care-seed-admin.mjs). Then Vitest runs tests/api/*.test.ts against it, and the
# Worker stops. Heavy, so run it through the guard, from the repository root, after
# `npm ci --ignore-scripts` in worker/:
#   GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash tests/api/run.sh [vitest filters]
# API_PIN_COST=library runs the Worker with production's PIN cost instead of the alpha's
# (worker/pin.ts), for correctness only (the lead, 23 Nov 2026).
# Local only: no Cloudflare credential is passed, Wrangler sends no metrics, nothing deploys,
# and nothing is downloaded. Made-up numbers and secrets only.
set -euo pipefail
cd "$(dirname "$0")"
ROOT=$(cd ../.. && pwd)
. ~/.nvm/nvm.sh >/dev/null && nvm use 22.23.4 >/dev/null
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_API_BASE_URL \
  CF_API_TOKEN CF_API_KEY CF_EMAIL CF_ACCOUNT_ID CF_API_BASE_URL
export WRANGLER_SEND_METRICS=false WRANGLER_SEND_ERROR_REPORTS=false

# The cached Wrangler 4.151.3 if npx has it; else npx, which then refuses (--no) to install.
W=(npx --no wrangler@4.151.3)
for dir in ~/.npm/_npx/*/node_modules/wrangler; do
  if [ -f "$dir/bin/wrangler.js" ] && grep -q '"version": "4.151.3"' "$dir/package.json"; then
    W=(node "$dir/bin/wrangler.js")
    break
  fi
done

# A time limit for one step, in seconds: macOS has no `timeout`, and a hung step must not hold
# the machine's heavy-job lock.
limit() {
  local seconds=$1
  shift
  perl -e 'alarm shift @ARGV; exec @ARGV or die "exec: $!\n"' "$seconds" "$@"
}

[ -d "$ROOT/worker/node_modules/better-auth" ] || { echo "api: run npm ci --ignore-scripts in worker/ first" >&2; exit 3; }
[ -f .dev.vars ] || cp .dev.vars.example .dev.vars
for port in 8791 9240 8792 9241; do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
    echo "api: port $port is in use; stop that first" >&2
    exit 5
  fi
done

# Every process this script starts, stopped on any exit, even before the Worker starts (F19).
descendants() {
  local child
  for child in $(pgrep -P "$1" || true); do
    echo "$child"
    descendants "$child"
  done
}
early() { kill -TERM $(descendants $$ | tr '\n' ' ') 2>/dev/null || true; }
trap early EXIT

STAMP=$(date +%Y%m%d-%H%M%S)
STATE=".wrangler/runs/$STAMP"
LOG="$STATE/wrangler.log"
mkdir -p "$STATE"
ADMIN=+639000000009

echo "api: $(date +%T) migrations and the admin seed, on a fresh local D1 (tests/api/$STATE)"
limit 120 "${W[@]}" d1 migrations apply tbph-care-local --local --persist-to "$STATE" </dev/null >>"$LOG" 2>&1 || { echo "api: migrations failed; see tests/api/$LOG" >&2; exit 4; }
node "$ROOT/scripts/care-seed-admin.mjs" --phone "$ADMIN" --name "Sample admin" --env local >"$STATE/seed.sql" 2>"$STATE/seed-setup.txt"
# The seed prints the admin's one-time setup secret to stderr (review TB-R3); the tests set the
# admin's first PIN with it (helpers.ts adminCookie). A made-up admin on a throwaway D1.
ADMIN_SETUP="$(sed -n 's/^  setup secret: //p' "$STATE/seed-setup.txt")"
[ -n "$ADMIN_SETUP" ] || { echo "api: the seed printed no setup secret; see tests/api/$STATE/seed-setup.txt" >&2; exit 4; }
limit 120 "${W[@]}" d1 execute tbph-care-local --local --persist-to "$STATE" --file "$STATE/seed.sql" </dev/null >>"$LOG" 2>&1 || { echo "api: the seed failed; see tests/api/$LOG" >&2; exit 4; }

# A D1 export and import round trip (MY-CARE-PLAN 8.2, T13), before the Worker starts. `from`
# gets the migrations and every table seeded (roundtrip-seed.ts), then `wrangler d1 export
# --local`; `to` is made from that export alone, with no migration applied first. Export has no
# --persist-to: it reads the D1 beside its config, so each side gets a generated config of its
# own in the run's folder. roundtrip.test.ts compares the two.
TRIP="$STATE/roundtrip"
for side in from to; do
  mkdir -p "$TRIP/$side"
  cat >"$TRIP/$side/wrangler.jsonc" <<EOF
{
  "name": "tbph-care-roundtrip-$side",
  "compatibility_date": "2026-10-15",
  "d1_databases": [{ "binding": "DB", "database_name": "tbph-care-local", "database_id": "local-only-roundtrip-$side", "migrations_dir": "$ROOT/migrations" }]
}
EOF
done
trip() {
  limit 120 "${W[@]}" "$@" </dev/null >>"$TRIP/wrangler.log" 2>&1 || { echo "api: the round trip failed at d1 $2; see tests/api/$TRIP/wrangler.log" >&2; exit 4; }
}
echo "api: $(date +%T) a D1 export and import round trip (tests/api/$TRIP)"
trip d1 migrations apply tbph-care-local --local -c "$TRIP/from/wrangler.jsonc"
node "$ROOT/tests/api/roundtrip-seed.ts" >"$TRIP/seed.sql"
trip d1 execute tbph-care-local --local -c "$TRIP/from/wrangler.jsonc" --file "$TRIP/seed.sql"
trip d1 export tbph-care-local --local -c "$TRIP/from/wrangler.jsonc" --output "$TRIP/export.sql"
trip d1 execute tbph-care-local --local -c "$TRIP/to/wrangler.jsonc" --file "$TRIP/export.sql"

PIN_COST="${API_PIN_COST:-alpha}"
case "$PIN_COST" in alpha|library) ;; *) echo "api: API_PIN_COST must be alpha or library" >&2; exit 2 ;; esac
echo "api: $(date +%T) starting the Worker (PIN_COST=$PIN_COST)"
"${W[@]}" dev --persist-to "$STATE" --ip 127.0.0.1 --port 8791 --inspector-port 9240 --log-level info --var "PIN_COST:$PIN_COST" </dev/null >>"$LOG" 2>&1 &
WRANGLER=$!

KNOWN=""
stop() {
  local pids
  pids="$WRANGLER $(descendants "$WRANGLER" | tr '\n' ' ') $KNOWN"
  kill -TERM $pids 2>/dev/null || true
  sleep 2
  kill -KILL $pids 2>/dev/null || true
  local left=""
  for pid in $KNOWN; do kill -0 "$pid" 2>/dev/null && left="$left $pid"; done
  echo "api: $(date +%T) Worker stopped${left:+; STILL RUNNING:$left}"
}
trap stop EXIT

for _ in $(seq 1 90); do
  curl -m 3 -fsS -o /dev/null http://127.0.0.1:8791/api/v1/health 2>/dev/null && break
  sleep 1
done
curl -m 3 -fsS -o /dev/null http://127.0.0.1:8791/api/v1/health || { echo "api: the Worker didn't answer; see tests/api/$LOG" >&2; exit 4; }
# Every process under Wrangler now, so each is stopped even if Wrangler dies first.
KNOWN="$(descendants "$WRANGLER" | tr '\n' ' ')"
D1=$(ls "$STATE"/v3/d1/miniflare-D1DatabaseObject/*.sqlite | head -1)

echo "api: $(date +%T) tests"
cd "$ROOT"
TEST_CODE="$(grep '^ALPHA_TEST_CODE=' tests/api/.dev.vars | cut -d= -f2)"
set +e
API_BASE=http://127.0.0.1:8791 \
  API_RUN="$ROOT/tests/api/$STATE" \
  API_ROUNDTRIP="$ROOT/tests/api/$TRIP" \
  API_D1_FILE="$ROOT/tests/api/$D1" \
  API_LOG="$ROOT/tests/api/$LOG" \
  API_ADMIN_PHONE="$ADMIN" \
  API_ADMIN_SETUP="$ADMIN_SETUP" \
  API_TEST_CODE="$TEST_CODE" \
  API_PIN_COST="$PIN_COST" \
  limit 900 node node_modules/.bin/vitest run --config tests/api/vitest.config.ts "$@"
status=$?
set -e
trap - EXIT
stop
# list-reads.test.ts's figures (G4), when it ran.
[ ! -f "tests/api/$STATE/list-reads.txt" ] || echo "api: $(cat "tests/api/$STATE/list-reads.txt")"

# The retention job on a running Worker (RUNBOOK 9.1). Each arm starts the Worker again, with
# Wrangler's --test-scheduled, on a fresh local D1 of its own: the job deletes across the whole
# database, so it shares none with the files above. tests/api/scheduled/<arm>.test.ts seeds it,
# runs the job through /__scheduled and checks it; then the Worker stops. The production arm has
# production's settings: ENVIRONMENT, PIN_COST and an https SITE_ORIGIN as --var, and the secrets
# without ALPHA_TEST_CODE as an --env-file, which Wrangler then reads instead of .dev.vars. Its
# readiness probe answers 503 by design, so both arms wait for Wrangler's "Ready on" line instead.
LOGS="tests/api/$LOG"
scheduled() {
  local arm=$1 dir="$ROOT/tests/api/$STATE/scheduled-$1" d1 rc
  shift
  mkdir -p "$dir"
  LOGS="$LOGS $dir/wrangler.log"
  echo "api: $(date +%T) the retention job, $arm settings (tests/api/$STATE/scheduled-$arm)"
  trap early EXIT
  limit 120 "${W[@]}" d1 migrations apply tbph-care-local --local --config "$ROOT/tests/api/wrangler.jsonc" --persist-to "$dir" </dev/null >>"$dir/wrangler.log" 2>&1 ||
    { echo "api: migrations failed; see $dir/wrangler.log" >&2; return 4; }
  "${W[@]}" dev --config "$ROOT/tests/api/wrangler.jsonc" --persist-to "$dir" --ip 127.0.0.1 --port 8792 --inspector-port 9241 --log-level info --test-scheduled "$@" \
    </dev/null >>"$dir/wrangler.log" 2>&1 &
  WRANGLER=$!
  KNOWN=""
  trap stop EXIT
  for _ in $(seq 1 90); do
    grep -q 'Ready on http://127.0.0.1:8792' "$dir/wrangler.log" && break
    sleep 1
  done
  if ! grep -q 'Ready on http://127.0.0.1:8792' "$dir/wrangler.log"; then
    echo "api: the Worker didn't start; see $dir/wrangler.log" >&2
    trap - EXIT
    stop
    return 4
  fi
  KNOWN="$(descendants "$WRANGLER" | tr '\n' ' ')"
  d1=$(ls "$dir"/v3/d1/miniflare-D1DatabaseObject/*.sqlite | grep -v '/metadata.sqlite$' | head -1)
  set +e
  API_SCHEDULED="$arm" API_BASE=http://127.0.0.1:8792 API_D1_FILE="$d1" API_LOG="$dir/wrangler.log" \
    limit 300 node node_modules/.bin/vitest run --config tests/api/vitest.config.ts
  rc=$?
  set -e
  trap - EXIT
  stop
  return $rc
}
scheduled local || status=1
grep -v '^ALPHA_TEST_CODE=' tests/api/.dev.vars >"tests/api/$STATE/production.env"
scheduled production --var ENVIRONMENT:production --var PIN_COST:library --var SITE_ORIGIN:https://example.org --env-file "$ROOT/tests/api/$STATE/production.env" || status=1

# T10, once every line is written: the Workers' logs hold no phone number, PIN or code from
# the tests (helpers.ts: the numbers, the three PINs and the test code; every made-up number is
# +639000NNNNNN, list-reads.test.ts's seed among them), no invitation or sharing code as people
# see them (TBPH-XXXX-XXXX), no record value (the fixtures all contain "Sample record fixture"),
# and no admin setup secret, shown or bare (review TB-R3).
SECRET_CHAR='[2-9A-HJ-NP-TV-Z]'
if grep -E -q "\+?639000[0-9]{6}|\b0?9000[0-9]{6}\b|135790|864213|975310|$TEST_CODE|TBPH-[0-9A-Z]{4}-[0-9A-Z]{4}|Sample record fixture|($SECRET_CHAR{4}-){7}$SECRET_CHAR{4}|\b$SECRET_CHAR{32}\b" $LOGS; then
  echo "api: FAIL (T10): a Worker's log holds a test phone number, PIN or code; see $LOGS" >&2
  status=1
elif [ $? -ne 1 ]; then # grep says 1 for no match, 2 for a log it couldn't read
  echo "api: FAIL (T10): a Worker's log is missing; see $LOGS" >&2
  status=1
else
  echo "api: T10: the Workers' logs hold no test phone number, PIN or code."
fi
exit "$status"
