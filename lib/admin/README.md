# Admin request desk and client directory

Screens: `app/admin/requests` (list, tabs, sort, search, counts strip) and
`app/admin/requests/[id]` (one request, photos, status, notes, logbook).
Photos open through `app/admin/requests/[id]/files/[fileId]`, which answers
with a redirect to a signed link that lasts 60 seconds.

Clients: `app/admin/clients` (list: kind tabs, sort, search, paging) and
`app/admin/clients/[key]` (one client: requests, recent activity, contact).
Who counts as one client is decided in the database (migration 0009,
`client_group_key`): a signed-in request belongs to its account; a guest
request belongs to the account with the same email address (lower case, trimmed)
or else to one guest client per address. The key in web addresses is an account
id or `guest-` plus the md5 of the address, so no email address appears in a URL.
Grouping is only for the admin's view; nothing is attached to an account, and
unconfirmed guest emails are flagged. Later account access to a request must use
verified email only.

Needs migrations 0007 (logbook, status and note functions), 0008
(last activity, counts function) and 0009 (client directory functions) in the
live project BEFORE the screens are used.

## Rules the code enforces

- The admin check runs inside every page, action and route handler
  (`lib/auth/admin.ts`), answered by the database (`is_admin()`), never by
  anything the browser sent. A signed-in person who is not the admin gets an
  ordinary "not found" page.
- Everything runs under the admin's own session, never the server key, so
  row-level security stays as the second lock.
- Sort, tab and page come from fixed lists and clamps; search text is reduced
  to letters, digits, space and `@ . + -` (`lib/admin/desk.ts`). Nothing from
  the address bar reaches a database filter as it was typed.
- Text written by requesters is shown as plain text only.
- No long-lived photo address is placed in a page, and the holding folder
  `pending/` can never be opened.
- Changing a status or adding a note goes through `set_request_status` and
  `add_request_note`; the database writes the logbook itself.

## Tests

- `tests/admin-desk.test.ts` and `tests/admin-clients.test.ts` (logic and query
  construction, part of `bash tests/run-intake-tests.sh`).
- `tests/e2e-admin/run.sh`: the built server against a fake Supabase, as
  signed-out, non-admin and admin visitors, including forged and invalid
  action posts. Build first with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399`.

Limits: the client list searches name and email only; a search for a reference code (OLU-XXXXXXXX) is not supported yet;
the list searches name and email only. There is no delete button by design.
