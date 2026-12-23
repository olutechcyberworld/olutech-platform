# Sign-in, second factor, session limits and roles

Everything that decides who is signed in, what they may open and for how long.

## Files

- `policy.ts`: the rules, pure functions only. Roles, which roles need the second
  factor, where each role lands after sign-in, session limits, staff areas.
- `stamp.ts`: the session stamp, a small signed cookie (`olu_session`).
- `staff.ts`: `checkStaff(roles)`, the one answer to "may this visitor act as one of
  these roles right now". `admin.ts` builds `requireAdmin` (pages) and
  `getAdminContext` (actions and route handlers) on it.
- `dal.ts`: `getCurrentUser` (includes the assurance level), `getRole`.
- `../../app/auth/callback/route.ts`: finishes Google sign-in, starts the stamp, routes
  by role. `../../app/auth/mfa/*`: the authenticator page.
- `../supabase/proxy.ts`: applies the session limits early and records activity.

## What a staff sign-in looks like

1. Google sign-in. The callback reads the role from the database and starts the stamp.
2. Admin and contributor sessions are `aal1` at this point and are sent to `/auth/mfa`:
   first time, set up an authenticator app (QR code); afterwards, enter the 6-digit code.
3. The session becomes `aal2` and the visitor lands on their own home (`/admin` for
   an admin) or the page they asked for.

An `aal1` staff session sees no admin data anywhere: pages and actions refuse it in the
app (`checkStaff`), and, once migration 0010 is run, the database refuses it too
(`is_admin()` and `is_contributor()` require `aal2`), so the Data API cannot be used to
skip the app.

## Session limits and prompts

Values are in `SESSION_LIMITS` in `policy.ts` (decided 20 December 2026).

| Role | Idle | Total |
|---|---|---|
| admin | 15 minutes | 1 hour |
| contributor | 15 minutes | 1 hour |
| client | none | none (Supabase default) |

Nobody is signed out without being asked first:
- **Idle.** After 14 minutes with no activity on the page, a dialog asks "Are you still
  there?" with a one-minute countdown. "I am still here" keeps the session. At 15
  minutes the session ends.
- **Total.** Ten minutes before the hour is up, a dialog asks for a 6-digit code from the
  authenticator (either enrolled device works). A correct code starts a new hour.
  Ignoring it ends the session at the hour.
The browser side is `app/auth/session/session-guard.tsx` (mounted in the admin layout);
the order of its rules is `session-timing.ts`, tested on its own. Times come from the
server (`GET /auth/session`), so the laptop's clock does not matter, and a second tab
is asked before the idle question is shown.

The server enforces the same limits whatever the page does, so a copied cookie used
without the page still runs out. The session stamp (`olu_session`) records the role,
when the hour began and when the visitor was last seen. The page reports activity at
most every 30 seconds (`POST /auth/session`, which can never start a new hour), and the
proxy also records it on every staff request. Because of that reporting delay the server's
idle limit carries a one-minute allowance (`idleAllowanceSeconds`), so the server never
ends a session before the prompt would. When a limit is passed the proxy signs the
session out at Supabase (a copied refresh token stops working), clears both cookies and
shows "Your session ended to keep the account safe". Staff areas require a valid stamp.

The stamp is signed with `INTAKE_HMAC_SECRET` (at least 32 characters, already required
for the request form). If it is missing, staff sign-in is refused rather than run
without limits.

Limits of this design, stated plainly:
- They are checked when the visitor makes a request. A stolen refresh token used only
  against Supabase's own API is not stopped by the app. Supabase's Pro plan can set a
  maximum session length and an inactivity timeout itself (1 hour and 15 minutes); set
  them there when the project moves to Pro, as a second layer.
- Access tokens already issued stay valid until they expire (about an hour) after a
  sign-out. The authenticator requirement in the database applies to them as well.
- A client who opens an admin address is never signed out by the prompts: the session
  endpoint answers 403 ("not staff") and the page stays silent.

## Roles

The three roles are the database enum (`client`, `contributor`, `admin`). "Staff" means
admin and contributor. Finer staff roles (for example a support role that can read
requests but not payments) would need a new value in the enum, a migration and an entry
in `policy.ts`; nothing here prevents that. To open the contributor area when its
screens exist:
1. put the pages under `/contributor`,
2. change `roleHome("contributor")` in `policy.ts`,
3. call `checkStaff(["contributor", "admin"])` in a guard like `requireAdmin`.
The proxy already protects `/contributor` and demands a stamp there.

A role change takes effect at the next sign-in: a stamp made for one role is refused
for another (promote someone, and they sign in again to use the new role).

## Authenticator recovery

Supabase's recovery codes are not yet available to projects, so recovery is by device:
- Enrol a second device while signed in with the first: `/auth/mfa?add=1`.
- Lost every device: in the SQL editor, with the person's email,
  `delete from auth.mfa_factors where user_id = (select id from public.profiles where email = '...');`
  then they sign in with Google and set up a new authenticator. Only the owner of the
  Supabase project can do this; treat access to that account (and its own two-factor)
  as the real master key.

## Tests

`tests/auth-policy.test.ts` (rules and stamp), `tests/e2e-admin/e2e.mjs` (the built
server against a fake Supabase: aal1 refusal, each session limit, forged and wrong-role
stamps, role routing, the authenticator page). They cannot prove Supabase's own
enrolment and verification calls; the first real enrolment on the live project is that
test.
