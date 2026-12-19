# Deploying to Netlify: runbook (prepared, not yet carried out)

Nothing here has been run against a real Netlify account. Facts below come
from Netlify's and Vercel's own documentation as read on 7 December 2026;
re-check anything that costs money or limits the site before relying on it.

## Why Netlify, in short

- Vercel's free "Hobby" plan is restricted by Vercel's own fair-use page to
  non-commercial personal use, so a business site needs their paid plan.
- Netlify's free plan allows commercial use, supports Next.js 16 (their
  changelog of 21 October 2025), runs full Node functions (the intake code
  uses `sharp`, which needs Node), and has scheduled functions and a
  client-address header the intake limits can read.
- Cloudflare Workers is a poor fit today: `sharp` is a native module that the
  Workers runtime does not run, and Cloudflare's own OpenNext page lists
  Node.js middleware as not yet supported (this app's `proxy.ts` is Node).

## What the free plan can carry

Free is 300 credits a month with a hard limit (no overage charge; the site
is paused when credits run out). Documented rates: 2 credits per 10,000
requests, 20 per GB delivered, 10 per GB-hour of function time, 15 per
production deploy. Deploy previews and branch deploys are not metered.

Rough arithmetic with assumed sizes (about 15 requests and 0.4 MB per page
view, 5 production deploys and about 20 credits of function time a month):
fixed cost about 95 credits, then about 11 credits per 1,000 page views, so
the free plan covers roughly 15,000 to 18,000 page views a month. Public
portfolio images are served from Supabase Storage, not Netlify. Check the
real figures on the usage page weekly. The Personal plan (1,000 credits,
optional auto recharge of 500 credits for $5) is the next step; its monthly
price is on Netlify's pricing page.

## Steps

1. Create a Netlify account on the free plan.
2. Decide how Netlify gets the code. Netlify's plan table lists private
   repository access for contributors as "N/A" on Free and Personal, and the
   wording is unclear. Check it before relying on a Git connection. If a
   private repository cannot be built there, deploy from your machine with
   the Netlify CLI instead (run `npx netlify deploy --help` for the current
   options); deploying from the CLI or API is available on every plan.
3. Node version: `.nvmrc` pins Node 26. Confirm Netlify's build offers it, or
   set `NODE_VERSION` in the project's build settings.
4. Set the environment variables in Netlify (names only here; values come
   from `.env.local` and your password manager, never from git or chat):

       NEXT_PUBLIC_SITE_URL            the address being served (see step 7)
       NEXT_PUBLIC_SUPABASE_URL
       NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
       SUPABASE_SECRET_KEY             secret, server only
       NEXT_PUBLIC_TURNSTILE_SITE_KEY  the real widget key
       TURNSTILE_SECRET_KEY            secret
       INTAKE_HMAC_SECRET              secret, 32+ random characters
       CRON_SECRET                     secret, shared with the sweep function
       TRUSTED_IP_HEADER               x-nf-client-connection-ip
       NEXT_PUBLIC_WHATSAPP_NUMBER     optional
       INTAKE_PENDING_CAP_BYTES        optional
       EMAIL_PROVIDER                  brevo or resend
       EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME, EMAIL_REPLY_TO (optional)
       BREVO_API_KEY or RESEND_API_KEY secret, whichever provider is chosen

   Settings beginning NEXT_PUBLIC_ are fixed into the build, so change them
   and rebuild. Netlify's own staff statement names `x-nf-client-connection-ip`
   as the one client-address header they stand behind; the intake code fails
   closed (answers 503) if the header is missing, so a first test submission
   proves it.
5. First deploy as a deploy preview (not metered). Check: the home page, `/request`, one
   text request (a 503 means the address header is not arriving; read the
   function log), the tracking email arrives and its link opens, and the
   admin pages after signing in. A preview address needs a temporary entry in
   Supabase's redirect allow list and Google's authorised origins; remove them
   after the test.
6. The hourly cleanup is `netlify/functions/intake-sweep.mts`. It calls
   `/api/cron/intake-sweep` with `CRON_SECRET`, only over https. After the
   first hour, confirm in the Netlify function log that it answered 200.
7. Domain: attach `olutechworld.com`. If Cloudflare's proxy sits in front of
   Netlify, the visitor address that reaches the site changes; use DNS-only
   records unless you have checked how the address header behaves, and
   re-test step 5 on the real domain. Then switch `NEXT_PUBLIC_SITE_URL`,
   Supabase's Site URL and redirect allow list, and Google's production
   client to the real domain (handoff section 9 launch checklist).
8. Create the real Turnstile widget (action `request`, real hostnames).
9. Weekly until stable: Netlify usage page, Supabase usage page.
10. Rollback: Netlify keeps previous production deploys; publish the last good
    one from the Deploys page. A database migration is not undone by this.

## Moving to lab.olutechworld.com (the Digital Lab rebrand)

Patch 0017 renames the platform to Olutech Digital Lab, a service of Olutech
DigitalHub. The code needs no setting change to run, but these settings follow the
new address. Do them when the sub-domain is pointed at the site, in this order.

1. Netlify: add `lab.olutechworld.com` as a domain alias and let it issue the
   certificate. Then set `NEXT_PUBLIC_SITE_URL` to `https://lab.olutechworld.com`
   and redeploy (it is fixed into the build).
2. Supabase, Authentication, URL Configuration: Site URL
   `https://lab.olutechworld.com`; add `https://lab.olutechworld.com/auth/callback`
   to the redirect list and remove the old address once the switch is confirmed.
3. Google Auth Platform: add `https://lab.olutechworld.com` as an authorised
   JavaScript origin of the OAuth client. The redirect URI stays the Supabase
   callback. The app name on the consent screen becomes Olutech Digital Lab.
4. Cloudflare Turnstile: add `lab.olutechworld.com` to the hostnames of the widget.
5. Email: the sender name defaults to Olutech Digital Lab. If `EMAIL_FROM_NAME` is
   set in Netlify, change it there.
6. Run `supabase/seed-services-catalogue.sql` once in the SQL editor of the project
   named "embedded and iot platform". Until then the Services page shows the
   catalogue from code, without prices, and request links open the form without a
   service chosen.
7. Keep `NEXT_PUBLIC_ALLOW_INDEXING` empty until the real launch.

The watermark stays `olutechworld.com` (it names the brand, not one sub-domain),
so published pictures do not need rebuilding.
