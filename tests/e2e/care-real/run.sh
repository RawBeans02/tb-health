#!/bin/bash
# My care's pages against the real Worker (MY-CARE-PLAN 8.4): `npm run test:care-real`. No stub:
# every /api request the pages make reaches worker/index.ts.
#   1. The sample, built as the alpha builds it (scripts/test-care.mjs: TBPH_CARE=true, TBPH_CHECK=false).
#   2. A fresh local D1: migrations and a seeded admin (scripts/care-seed-admin.mjs), as
#      tests/api/run.sh does.
#   3. The Worker on the cached Wrangler, serving that build's pages and the API at one origin, as
#      on the alpha (wrangler.jsonc beside this file), with the API tests' made-up secrets. Over
#      https, as the alpha is, with a certificate made for this run and thrown away with it: WebKit
#      keeps no Secure cookie from a plain-http page on 127.0.0.1. The browsers accept it unchecked
#      (the care-real projects' ignoreHTTPSErrors); the tests' own requests trust it alone
#      (NODE_EXTRA_CA_CERTS).
#   4. The care-real Playwright project against it; extra arguments go to Playwright, e.g.
#      `npm run test:care-real -- --project=care-real-webkit -g "Log out everywhere"`.
#   5. The Worker stops, T10 is checked on its log, and the plain sample is rebuilt last, so the
#      other projects find it (npm run build:sample), after a failed test or step too. Not after a
#      guard stop: the guard kills the whole run, this script with it, so nothing is rebuilt and
#      dist/ keeps the care build. Then run `npm run build:sample` through the guard before the
#      other projects or a dist/ compare (RUNBOOK 4).
# Heavy, so run it through the guard, from the repository root, after `npm ci --ignore-scripts`
# in worker/:
#   GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash -c '. ~/.nvm/nvm.sh && nvm use >/dev/null && npm run test:care-real'
# Local only: no Cloudflare credential is passed, Wrangler sends no metrics, nothing deploys,
# and nothing is downloaded. Made-up numbers, names and secrets only.
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD
ROOT=$(cd ../../.. && pwd)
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

PORT=8793
BASE="https://127.0.0.1:$PORT"
[ -d "$ROOT/worker/node_modules/better-auth" ] || { echo "care-real: run npm ci --ignore-scripts in worker/ first" >&2; exit 3; }
SECRETS="$ROOT/tests/api/.dev.vars"
[ -f "$SECRETS" ] || cp "$ROOT/tests/api/.dev.vars.example" "$SECRETS"
for port in $PORT 9242; do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
    echo "care-real: port $port is in use; stop that first" >&2
    exit 5
  fi
done

# Every process this script starts, stopped on any exit (tests/api/run.sh, F19).
descendants() {
  local child
  for child in $(pgrep -P "$1" || true); do
    echo "$child"
    descendants "$child"
  done
}
WRANGLER=""
KNOWN=""
stop() {
  [ -n "$WRANGLER" ] || return 0
  local pids left=""
  pids="$WRANGLER $(descendants "$WRANGLER" | tr '\n' ' ') $KNOWN"
  kill -TERM $pids 2>/dev/null || true
  sleep 2
  kill -KILL $pids 2>/dev/null || true
  for pid in $KNOWN; do kill -0 "$pid" 2>/dev/null && left="$left $pid"; done
  WRANGLER=""
  echo "care-real: $(date +%T) Worker stopped${left:+; STILL RUNNING:$left}"
}
# Last, whenever this script exits on its own (a failure too): the Worker and anything else
# stopped, then the plain sample rebuilt. A guard stop kills the run before this (step 5 above).
finish() {
  local status=$?
  trap - EXIT
  stop
  kill -TERM $(descendants $$ | tr '\n' ' ') 2>/dev/null || true
  echo "care-real: $(date +%T) the plain sample, rebuilt for the other projects"
  (cd "$ROOT" && TBPH_CARE='' TBPH_CHECK='' npm run build:sample) || { [ "$status" -ne 0 ] || status=1; }
  exit "$status"
}
trap finish EXIT

STAMP=$(date +%Y%m%d-%H%M%S)
STATE=".wrangler/runs/$STAMP"
LOG="$STATE/wrangler.log"
mkdir -p "$STATE"
ADMIN=+639000000809

# The alpha's switches (RUNBOOK 4; scripts/test-care.mjs): without Check, with My care, not production.
echo "care-real: $(date +%T) the care build"
(cd "$ROOT" && TBPH_CARE=true TBPH_CHECK=false TBPH_PRODUCTION='' SITE_URL=https://tbph-care-alpha.example.workers.dev npm run build:sample)

echo "care-real: $(date +%T) migrations and the admin seed, on a fresh local D1 (tests/e2e/care-real/$STATE)"
limit 120 "${W[@]}" d1 migrations apply tbph-care-local --local --config "$HERE/wrangler.jsonc" --persist-to "$STATE" </dev/null >>"$LOG" 2>&1 ||
  { echo "care-real: migrations failed; see tests/e2e/care-real/$LOG" >&2; exit 4; }
node "$ROOT/scripts/care-seed-admin.mjs" --phone "$ADMIN" --name "Sample admin" --env local >"$STATE/seed.sql" 2>"$STATE/seed-setup.txt"
# The seed prints the admin's one-time setup secret to stderr (review TB-R3); the tests set the
# admin's first PIN with it (seed.ts). A made-up admin on a throwaway D1.
ADMIN_SETUP="$(sed -n 's/^  setup secret: //p' "$STATE/seed-setup.txt")"
[ -n "$ADMIN_SETUP" ] || { echo "care-real: the seed printed no setup secret; see tests/e2e/care-real/$STATE/seed-setup.txt" >&2; exit 4; }
limit 120 "${W[@]}" d1 execute tbph-care-local --local --config "$HERE/wrangler.jsonc" --persist-to "$STATE" --file "$STATE/seed.sql" </dev/null >>"$LOG" 2>&1 ||
  { echo "care-real: the seed failed; see tests/e2e/care-real/$LOG" >&2; exit 4; }

# A certificate for 127.0.0.1 alone, valid for a day, in this run's git-ignored folder.
CERT="$STATE/cert.pem"
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$STATE/key.pem" -out "$CERT" -days 1 -subj "/CN=127.0.0.1" \
  -addext "subjectAltName=IP:127.0.0.1" >"$STATE/cert.txt" 2>&1 || { echo "care-real: openssl made no certificate; see tests/e2e/care-real/$STATE/cert.txt" >&2; exit 4; }

echo "care-real: $(date +%T) starting the Worker at $BASE"
"${W[@]}" dev --config "$HERE/wrangler.jsonc" --env-file "$SECRETS" --persist-to "$STATE" --ip 127.0.0.1 --port $PORT --inspector-port 9242 --log-level info \
  --local-protocol https --https-key-path "$STATE/key.pem" --https-cert-path "$CERT" </dev/null >>"$LOG" 2>&1 &
WRANGLER=$!
for _ in $(seq 1 90); do
  curl --cacert "$CERT" -m 3 -fsS -o /dev/null "$BASE/api/v1/health" 2>/dev/null && break
  sleep 1
done
curl --cacert "$CERT" -m 3 -fsS -o /dev/null "$BASE/api/v1/health" || { echo "care-real: the Worker didn't answer; see tests/e2e/care-real/$LOG" >&2; exit 4; }
curl --cacert "$CERT" -m 3 -fsS -o /dev/null "$BASE/care/account" || { echo "care-real: the Worker serves no care page; see tests/e2e/care-real/$LOG" >&2; exit 4; }
# Every process under Wrangler now, so each is stopped even if Wrangler dies first.
KNOWN="$(descendants "$WRANGLER" | tr '\n' ' ')"

echo "care-real: $(date +%T) tests"
cd "$ROOT"
TEST_CODE="$(grep '^ALPHA_TEST_CODE=' "$SECRETS" | cut -d= -f2)"
PROJECT=()
case " $* " in *" --project"*) ;; *) PROJECT=(--project=care-real) ;; esac
set +e
TBPH_CARE_REAL_BASE="$BASE" \
  NODE_EXTRA_CA_CERTS="$HERE/$CERT" \
  CARE_REAL_ADMIN_PHONE="$ADMIN" \
  CARE_REAL_ADMIN_SETUP="$ADMIN_SETUP" \
  CARE_REAL_TEST_CODE="$TEST_CODE" \
  limit 1200 npx playwright test ${PROJECT[@]+"${PROJECT[@]}"} "$@"
status=$?
set -e
stop

# T10, once every line is written: the Worker's log holds no phone number, PIN or code from the
# tests (every made-up number is +639000NNNNNN; seed.ts's PINs; the test code), no invitation or
# sharing code as people see them (TBPH-XXXX-XXXX), and no admin setup secret, shown or bare
# (tests/api/run.sh).
SECRET_CHAR='[2-9A-HJ-NP-TV-Z]'
if grep -E -q "\+?639000[0-9]{6}|\b0?9000[0-9]{6}\b|135790|975310|$TEST_CODE|TBPH-[0-9A-Z]{4}-[0-9A-Z]{4}|($SECRET_CHAR{4}-){7}$SECRET_CHAR{4}|\b$SECRET_CHAR{32}\b" "tests/e2e/care-real/$LOG"; then
  echo "care-real: FAIL (T10): the Worker's log holds a test phone number, PIN or code; see tests/e2e/care-real/$LOG" >&2
  status=1
elif [ $? -ne 1 ]; then # grep says 1 for no match, 2 for a log it couldn't read
  echo "care-real: FAIL (T10): the Worker's log is missing; see tests/e2e/care-real/$LOG" >&2
  status=1
else
  echo "care-real: T10: the Worker's log holds no test phone number, PIN or code."
fi
exit "$status"
