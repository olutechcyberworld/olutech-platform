#!/usr/bin/env bash
# Usage (from the project root, after `npm run build` with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399):
#   bash tests/e2e-admin/run.sh
# The build must have been made with that Supabase address, because public
# settings are baked in at build time. Starts the fake Supabase and the built
# server, runs the checks, and stops both by process id.
set -u
cd "$(dirname "$0")/../.."
PORT="${E2E_PORT:-3101}"
# A leftover server from an earlier run would answer instead of the fresh one and
# could make a broken build look healthy. Refuse to run if either port is busy.
for busy in "http://127.0.0.1:54399/" "http://localhost:$PORT/login"; do
  if curl -s -m 2 -o /dev/null "$busy"; then
    echo "Port already in use ($busy). Stop the old test servers first." >&2
    exit 2
  fi
done
node tests/e2e-admin/mock-supabase.mjs >/tmp/olu-mock.log 2>&1 &
MOCK_PID=$!
NEXT_PUBLIC_SITE_URL=http://localhost:3000 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x SUPABASE_SECRET_KEY=x TURNSTILE_SECRET_KEY=x \
INTAKE_HMAC_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA \
CRON_SECRET=e2e-cron-secret-0123456789 \
setsid npx next start -p "$PORT" >/tmp/olu-next.log 2>&1 &
NEXT_PID=$!
cleanup() { kill -TERM -- "-$NEXT_PID" 2>/dev/null; kill "$NEXT_PID" "$MOCK_PID" 2>/dev/null; }
trap cleanup EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "http://localhost:$PORT/login" && break; sleep 1; done
E2E_BASE="http://localhost:$PORT" node tests/e2e-admin/e2e.mjs
