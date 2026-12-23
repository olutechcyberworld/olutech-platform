#!/usr/bin/env bash
# Runs every intake test. From the project root:  bash tests/run-intake-tests.sh
# Needs:  npm install -D tsx
# The browser tests also need:  npm install -D jsdom @testing-library/react @testing-library/dom
set -u
cd "$(dirname "$0")/.."
status=0

echo "== logic and server tests"
NODE_OPTIONS=--conditions=react-server npx tsx --tsconfig tsconfig.test.json --test \
  tests/intake-units.test.ts tests/intake-handlers.test.ts tests/intake-client-flow.test.ts \
  tests/intake-tracking.test.tsx tests/email-providers.test.ts tests/admin-desk.test.ts tests/admin-clients.test.ts tests/netlify-sweep.test.ts tests/site-youtube.test.ts tests/portfolio-units.test.ts tests/portfolio-pipeline.test.ts tests/portfolio-guards.test.ts tests/portfolio-watermark.test.ts tests/portfolio-publish.test.ts tests/portfolio-sweep.test.ts tests/netlify-portfolio-sweep.test.ts tests/site-catalogue.test.ts tests/auth-policy.test.ts tests/site-nav.test.ts tests/session-timing.test.ts tests/retention-sweep.test.ts tests/netlify-retention-sweep.test.ts || status=1

echo "== page card tests"
npx tsx --tsconfig tsconfig.test.json --test tests/intake-track-card.test.tsx || status=1

if [ -d node_modules/jsdom ] && [ -d node_modules/@testing-library/react ]; then
  echo "== simulated-browser tests"
  npx tsx --tsconfig tsconfig.test.json --test \
    tests/intake-form.test.tsx tests/intake-track-button.test.tsx tests/site-facade.test.tsx tests/site-lab-ui.test.tsx || status=1
else
  echo "== simulated-browser tests SKIPPED (install jsdom and @testing-library/react to run them)"
fi
exit $status
