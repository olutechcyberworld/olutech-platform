-- =====================================================================
-- Olutech platform: migration 0010, second factor for staff
-- Run AFTER 0001 to 0009, in the SQL editor of the project named
-- "embedded and iot platform". Safe to run twice (idempotent).
--
-- READ THIS FIRST. Do not run this file until the admin has set up an
-- authenticator through the app (patch 0018) and has signed in with it at
-- least once. The file refuses to run otherwise (guard 2), because after it
-- runs a session without the second step is no longer an admin to the
-- database.
--
-- Why this exists
--   The app now asks staff for an authenticator code after Google sign-in.
--   That alone protects only the app. The browser holds a Supabase session
--   that can also talk to the Data API directly, and row-level security
--   decided "admin" from the profile row alone, so a stolen Google-only
--   session could skip the app and its second step entirely. Supabase puts
--   the assurance level of the session in the signed token (claim "aal":
--   "aal1" after Google only, "aal2" after a second factor). This file makes
--   is_admin() and is_contributor() require aal2, so every policy and every
--   admin function in the database, all of which ask those two, enforces the
--   second factor too. Nothing else changes: same signatures, same grants.
--
-- What it does not do
--   * The server key (service role) is unaffected; it never asks is_admin().
--   * It does not limit session length. That is done in the app (proxy.ts),
--     and on the Pro plan can also be set in the Auth settings.
--
-- If you are locked out (lost phone, no second device)
--   Run in the SQL editor, with your own email:
--     delete from auth.mfa_factors
--      where user_id = (select id from public.profiles where email = 'you@example.com');
--   Sign in again: no authenticator exists, so you are asked to set one up
--   (sessions without aal2 are not admin yet, but set-up needs only Google).
--   Enrolling a second device (/auth/mfa?add=1 while signed in) avoids this.
--   To switch the requirement off entirely, restore the two definitions in
--   section 3 (the copy in the comment there).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. Guards
-- ---------------------------------------------------------------------
do $$
begin
  -- 1. Right project, earlier migrations present.
  if to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.is_contributor()') is null
     or to_regclass('public.profiles') is null then
    raise exception 'Wrong project, or migrations 0001 to 0009 have not been run here. Open the SQL editor of the project named embedded and iot platform and run this file again.';
  end if;

  if to_regclass('auth.mfa_factors') is null then
    raise exception 'auth.mfa_factors is missing; this does not look like a Supabase project.';
  end if;

  -- 2. Never lock the owner out: at least one admin must already have a
  --    confirmed authenticator.
  if not exists (select 1
                   from public.profiles p
                   join auth.mfa_factors f on f.user_id = p.id
                  where p.role = 'admin'
                    and f.factor_type = 'totp'
                    and f.status = 'verified') then
    raise exception 'No admin has a confirmed authenticator yet. Sign in to the app as the admin, set one up at /auth/mfa, sign in once with it, then run this file again.';
  end if;
end
$$;


-- ---------------------------------------------------------------------
-- 3. The two role checks, now requiring a second factor.
--    CREATE OR REPLACE keeps the existing privileges (revoked from public and
--    anon, granted to authenticated), so nothing needs re-granting.
--
--    Previous definitions, for rolling back:
--      select coalesce((select role from public.profiles
--                        where id = (select auth.uid())) = 'admin', false);
--      select coalesce((select role from public.profiles
--                        where id = (select auth.uid())) = 'contributor', false);
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role from public.profiles where id = (select auth.uid())) = 'admin'
    and (select auth.jwt() ->> 'aal') = 'aal2',
    false
  );
$$;

create or replace function public.is_contributor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role from public.profiles where id = (select auth.uid())) = 'contributor'
    and (select auth.jwt() ->> 'aal') = 'aal2',
    false
  );
$$;


-- ---------------------------------------------------------------------
-- 4. After running: verify (read-only checks, run each by hand)
--
--    -- a) both definitions now mention the assurance level (two rows, true):
--    select p.proname, pg_get_functiondef(p.oid) like '%aal2%' as requires_aal2
--      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public' and p.proname in ('is_admin', 'is_contributor')
--     order by 1;
--
--    -- b) privileges unchanged (anon false, authenticated true, both rows):
--    select p.proname,
--           has_function_privilege('anon', p.oid, 'execute')          as anon_can,
--           has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can
--      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public' and p.proname in ('is_admin', 'is_contributor')
--     order by 1;
--
--    -- c) the standing audit after every migration (must return 0):
--    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public' and p.prosecdef
--       and has_function_privilege('anon', p.oid, 'execute');
--
--    -- d) then, in the app: sign out, sign in as admin, pass the authenticator
--    --    step, and open /admin/requests. It must load. Signing in and
--    --    stopping at the authenticator step must show no admin data.
-- ---------------------------------------------------------------------
