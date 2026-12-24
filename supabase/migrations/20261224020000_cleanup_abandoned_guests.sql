-- =============================================================================
-- Daily cleanup of abandoned guest and demo accounts
--
-- "Start your climb" and the live demo both run as Supabase anonymous users.
-- A visitor who never saves their climb leaves an empty temporary account
-- behind. Once a day this deletes the anonymous accounts that are at least
-- 30 days old AND have not been used for 30 days. Deleting the auth user
-- removes its rows everywhere through the existing `on delete cascade` keys.
--
-- It can only ever match accounts nobody saved:
--   * is_anonymous must be true. Saving at the summit (or creating an account)
--     turns that off, so saved accounts never match.
--   * no email, no phone, and no email change waiting for confirmation (a guest
--     who typed their email but has not confirmed it yet is left alone).
--   * created more than 30 days ago, no sign-in and no session activity in the
--     last 30 days.
-- The function refuses a window shorter than 7 days, deletes at most 1,000
-- accounts per run, and cannot be called through the API (execute revoked).
-- =============================================================================

create or replace function public.cleanup_abandoned_anonymous_users(max_age interval default interval '30 days')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  if max_age < interval '7 days' then
    raise exception 'max_age must be at least 7 days';
  end if;

  with doomed as (
    select u.id
    from auth.users u
    where u.is_anonymous is true
      and u.email is null
      and coalesce(u.phone, '') = ''
      and coalesce(u.email_change, '') = ''
      and u.created_at < now() - max_age
      and coalesce(u.last_sign_in_at, u.created_at) < now() - max_age
      and not exists (
        select 1 from auth.sessions s
        where s.user_id = u.id
          and greatest(s.created_at, s.updated_at, s.refreshed_at::timestamptz) > now() - max_age
      )
    order by u.created_at
    limit 1000
  )
  delete from auth.users u using doomed where u.id = doomed.id;

  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.cleanup_abandoned_anonymous_users(interval) from public, anon, authenticated;

-- Schedule it daily at 09:17 UTC with pg_cron (skipped where pg_cron isn't available).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'cleanup-abandoned-guests',
      '17 9 * * *',
      'select public.cleanup_abandoned_anonymous_users()'
    );
  end if;
end $$;
