# Email (provider-neutral)

Application code sends email through one interface (`EmailProvider` in
`types.ts`). Which provider answers is decided by settings alone.

    EMAIL_PROVIDER      resend | brevo | console | none
                        unset: console in development, none in production
    EMAIL_FROM_ADDRESS  sender address on a domain verified with the provider
                        (required for resend and brevo)
    EMAIL_FROM_NAME     optional, default "Olutech Digital Lab"
    EMAIL_REPLY_TO      optional
    RESEND_API_KEY      needed only when EMAIL_PROVIDER=resend
    BREVO_API_KEY       needed only when EMAIL_PROVIDER=brevo
    EMAIL_TIMEOUT_MS    optional, 500 to 30000, default 8000

Server only. Keys go in `.env.local` and the host's settings, never in git,
never in a NEXT_PUBLIC_ variable, never in chat.

## Switching provider

Change `EMAIL_PROVIDER`, set the matching key, and redeploy. No code changes.
Adding a third provider is one adapter file in `providers/` plus one line in
`index.ts`.

## Rules the code enforces

- `console` is refused in production: a tracking link is private and must
  not reach a log.
- A failed send answers with a short code (`rate_limited`, `unauthorized`,
  `provider_error`, ...) and whether a retry makes sense. Provider replies,
  keys and links are never logged.
- Recipients must be one plain address (no commas, brackets, quotes or line
  breaks), checked before any network call.
- Every call has a hard timeout.
- Brevo's documentation says one body type per request, so the Brevo adapter
  sends the HTML when there is one and the plain text otherwise. Resend gets
  both.

## Before the first real send

1. Create the account and an API key with sending rights only, if the
   provider offers that.
2. Verify your sending domain in the provider's dashboard. It shows the exact
   DNS records (SPF, DKIM, and what it recommends for DMARC); add them in
   Cloudflare DNS exactly as shown. Until the domain is verified, sends are
   refused.
3. Set the variables above, send one request through `/request` with your own
   address, and confirm the email arrives and the link opens.

Tests: `tests/email-providers.test.ts` (fake network, no real account needed).
