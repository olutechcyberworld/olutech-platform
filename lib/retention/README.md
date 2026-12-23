# Request retention: closing and deleting requests after 7 days

Owner decision of 20 December 2026: a request that does not become an order is closed
and deleted after 7 days, and the person is told by email. The same promise is in the
public service schedule (`lib/site/schedule.ts`); `tests/retention-sweep.test.ts` keeps
the two together.

## What "became an order" means today

Orders are not built in the app yet, so accepting a quote is recorded by setting the
request's status to **accepted**. A request is never due if its status is accepted or
an order row points at it. Everything else (new, reviewing, quoted, declined, spam) is
due 7 days after it was received. A request you are still quoting on day 6 is closed on
day 7 unless you accept it first.

## How it runs

`netlify/functions/retention-sweep.mts` calls `/api/cron/retention-sweep` every six
hours (a quarter past, UTC) with `CRON_SECRET`. The route runs `sweepRetention`
(`sweep.ts`), which uses the database functions of migration 0011 (callable only with the
server key), Storage and the email provider. For each due request, in this order:

1. spam is deleted with no email; anything else is emailed first (the send is recorded
   so a retry never sends twice);
2. if the email cannot be sent, the request waits for the next run, for up to 24 hours
   past the deadline (`RETENTION.graceHours`), and is then deleted without a notice;
3. the row is deleted (photo rows and the logbook go with it); the database re-checks
   that the request is still due and not accepted;
4. the photo files are removed from storage. If that fails, the hourly intake cleanup
   removes the orphaned files within hours.

## Dry run first

The job starts in **dry-run mode**: it counts what is due and changes nothing. Only the
exact setting `RETENTION_DRY_RUN=false` on the host turns deletion on. The response and the
log line hold counts only, never a name or an address. Read the log of a dry run, check
the count is what you expect, and only then switch it on. The first real run closes
everything already older than 7 days, including test requests, and emails the addresses
on them.

## Not covered

Accounts. A person who signed in to attach photos keeps their account after their
request is deleted. Decide with the legal review whether accounts with no request or
order are removed, and after how long.

## Changing the period

`RETENTION.days` in `config.ts`, the wording in `lib/site/schedule.ts` and the tracking
page wording in `lib/intake/tracking-copy.ts` must change together; the migration takes
the number as an argument, so no new migration is needed.
