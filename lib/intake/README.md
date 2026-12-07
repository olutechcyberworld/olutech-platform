# Request intake (server code)

Needs migration 0006 in the database. Design record: handoff section 5B plus
the decisions of 28 November 2026 (sign-in for attachments, images only,
database tickets, nothing uploaded is trusted).

## Install

    npm install zod sharp
    npm install -D tsx          # only to run the tests

## Environment variables (server only, never NEXT_PUBLIC_)

Already in use: NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_SUPABASE_URL,
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY.

New:

    TURNSTILE_SECRET_KEY    Cloudflare Turnstile secret. For local work use
                            Cloudflare's published dummy secret, never a real one in git.
    INTAKE_HMAC_SECRET      32 or more random characters. Keys the hashes of IP
                            addresses and email addresses used for rate limits.
                            Generate with: openssl rand -base64 36
    TRUSTED_IP_HEADER       Name of the header your HOST sets with the real
                            visitor address (required in production). Examples:
                            x-forwarded-for, x-real-ip, cf-connecting-ip.
                            Decide it when hosting is chosen and test it with a
                            real request. If the header holds a list, the LAST
                            entry is used.
    CRON_SECRET             Random string; the sweep endpoint accepts only
                            "Authorization: Bearer <this>".
    INTAKE_PENDING_CAP_BYTES  optional, default 314572800 (300 MiB)

Local development: leave TRUSTED_IP_HEADER empty; every local visitor then
shares one counter. In production a missing or wrong header makes the
endpoints answer 503 and log the reason (fail closed).

Public (used by the request page):

    NEXT_PUBLIC_TURNSTILE_SITE_KEY   Turnstile site key (public by design). For local
                                     work use Cloudflare's dummy key 1x00000000000000000000AA.
                                     Create the real widget with the action "request"
                                     and your real hostnames only.
    NEXT_PUBLIC_WHATSAPP_NUMBER      optional, international format, used for the
                                     WhatsApp fallback links on the page

## Endpoints

All JSON, all POST except the sweep, all require the Origin header to equal
NEXT_PUBLIC_SITE_URL, all answer with `Cache-Control: no-store`.

POST /api/requests/prepare
  body  { turnstileToken, files?: [{ name, size, type }] }   (max 5 files, JPEG/PNG/WebP, 10 MiB each)
  200   { ticket, expiresInSeconds, uploads: [{ path, token }] }
  Files need a signed-in session (401 sign_in_required otherwise).
  The browser uploads each file with supabase-js
  storage.from("request-files").uploadToSignedUrl(path, token, file).

POST /api/requests
  body  { ticket, fields: { name, email?, whatsapp?, description, serviceSlug?, projectSlug?, source? },
          files?: [{ path, name? }] }          (paths exactly as returned by prepare)
  200   { ok: true }   (also for a repeated submit of the same ticket)
  A signed-in ticket takes the email from the account; the form value is ignored.
  After a rejected file (422 file_rejected, with index and reason) the files
  are deleted: start again from prepare.

GET or POST /api/cron/intake-sweep
  Authorization: Bearer <CRON_SECRET>. Run every hour or so from the host's
  scheduler. Deletes abandoned and orphaned files, then old counters and tickets.
  Answers 500 if any part failed, so a monitor can notice.

Other statuses: 400 bad_json, 403 forbidden, 410 ticket_invalid or ticket_expired,
413 too_large, 415 unsupported_media_type, 422 invalid_input, 429 rate_limited
(with Retry-After), 503 unavailable (misconfiguration, database or Turnstile down).

## Where things are

    config.ts    every limit and the environment check
    handlers.ts  the logic of prepare, submit and sweep (testable, no network of its own)
    deps.ts      the real connections (Supabase service key, session, Storage)
    images.ts    the two-gate image check and rebuild
    turnstile.ts, net.ts, crypto.ts, schemas.ts, email.ts (wording + hand-over to lib/email)

Email goes through lib/email, which hides the provider behind one interface.
email.ts here only builds the intake wording and hands it over; see
lib/email/README.md for the settings (EMAIL_PROVIDER and friends). A missing
or failing provider never blocks a request: it is saved, the failure is
logged as a short code, and the tracking link is simply not emailed.

## Tests

    bash tests/run-intake-tests.sh

Runs every intake test (it needs `npm install -D tsx`). The logic tests use
fakes for the database and Storage, so they need no network; the database
side is tested by migration 0006's own suite. The simulated-browser tests are
skipped unless the extra libraries from the last section are installed.
Under the hood the logic tests run with NODE_OPTIONS=--conditions=react-server
(so the `server-only` guard loads outside Next) and `--tsconfig tsconfig.test.json`.

## The request page (/request)

app/request/page.tsx is a static page; request-form.tsx is the form (it asks
/api/requests/session whether the visitor is signed in, and loads the service
list straight from Supabase with the publishable key, which RLS allows for
active services). All wording is in lib/intake/copy.ts; the browser-side
checks and the send sequence are in client-flow.ts.

Signed-out visitors can send a text request. To attach photos they sign in
(the link goes to /login?next=/request) and what they typed is kept in the
browser tab (sessionStorage) and restored on return. The page links to
/privacy, which does not exist yet. The consent wording is marked LEGAL REVIEW
in copy.ts; recording consent in the database would need a migration, so
decide that with the legal review.

Query parameters ?service=<slug> and ?project=<slug> pre-select a service or
show "inspired by" a published project (for "request something similar" buttons).

## Browser tests (optional, extra dev libraries)

    npm install -D jsdom @testing-library/react @testing-library/dom

Then `bash tests/run-intake-tests.sh` also runs the real form and the confirm
button in a simulated browser with a scripted network.

## The tracking page (/track/<token>)

The emailed link. The token is in the path, so the page is `noindex`,
`no-referrer` and never cached. It shows only: a short reference (OLU-xxxxxxxx,
the first 8 characters of the request id, which grants no access), the service
name, the received and last-update times (Africa/Lagos), and the status as
Received, Under review, Quote ready, Accepted or Closed. Declined and spam both
read as Closed. It never shows the name, email, description or files.

Lookups use only the SHA-256 hash of the token and are limited to 60 an hour per
network (bucket ip_track). An unknown or malformed link answers with a friendly
message (status 200, because the page streams).

While the email is unconfirmed the page offers a "Confirm my email" button. It
sends a POST to /api/requests/track/confirm (never a plain link, because mail
scanners open every link in an email and would confirm for the visitor). A
signed-in request is confirmed from the start. There is no request events table
yet, so there is no history beyond received and last update; a status timeline
would need a small migration.
