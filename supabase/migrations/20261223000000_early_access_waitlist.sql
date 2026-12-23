-- =============================================================================
-- Early-access waitlist
--   * waitlist_signups  — one row per email that asked to hear about launch
--   * waitlist_attempts — short-lived, IP-hashed log used only for rate limiting
--   * waitlist_register() — validate + rate-limit + insert in one transaction
--   * waitlist_trend()    — signups per day / week / month for the owner view
--
-- Both tables are SERVER-ONLY: RLS is enabled with no policies and the API
-- roles (anon, authenticated) get no grants, so the public form and the owner
-- dashboard both go through server code using the service role. Nothing here
-- touches existing tables.
-- =============================================================================

create table public.waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  -- Stored lower-cased and trimmed; uniqueness is on this value.
  email text not null
    check (char_length(email) between 3 and 254 and email = lower(btrim(email)) and email like '%_@_%'),
  first_name text check (first_name is null or char_length(first_name) between 1 and 80),
  -- Explicit opt-in: when it was given and the exact wording that was shown.
  consent_at timestamptz not null,
  consent_text text not null check (char_length(consent_text) between 1 and 500),
  -- Where on the site the person joined (nav, hero, summit, page).
  source text not null default 'page' check (source ~ '^[a-z0-9_-]{1,40}$'),
  created_at timestamptz not null default now()
);

create unique index waitlist_signups_email_key on public.waitlist_signups (email);
create index waitlist_signups_created_idx on public.waitlist_signups (created_at desc);

create table public.waitlist_attempts (
  id bigint generated always as identity primary key,
  -- HMAC-SHA256 of the client IP with a server secret. The raw IP is never stored.
  ip_hash text not null check (char_length(ip_hash) between 16 and 128),
  created_at timestamptz not null default now()
);

create index waitlist_attempts_ip_created_idx on public.waitlist_attempts (ip_hash, created_at desc);
create index waitlist_attempts_created_idx on public.waitlist_attempts (created_at);

-- -----------------------------------------------------------------------------
-- Register one signup. Returns 'joined', 'duplicate' or 'rate_limited'.
-- Every call counts as an attempt; attempts older than a day are pruned here,
-- so the table stays small without a cron job.
-- -----------------------------------------------------------------------------

create or replace function public.waitlist_register(
  p_email text,
  p_first_name text,
  p_consent_text text,
  p_source text,
  p_ip_hash text,
  p_max_per_ip integer default 5,
  p_ip_window interval default interval '10 minutes',
  p_max_global integer default 300,
  p_global_window interval default interval '1 minute'
)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_ip_count integer;
  v_global_count integer;
  v_id uuid;
begin
  delete from public.waitlist_attempts where created_at < now() - interval '1 day';

  select count(*) into v_ip_count
    from public.waitlist_attempts
    where ip_hash = p_ip_hash and created_at > now() - p_ip_window;
  select count(*) into v_global_count
    from public.waitlist_attempts
    where created_at > now() - p_global_window;

  insert into public.waitlist_attempts (ip_hash) values (p_ip_hash);

  if v_ip_count >= p_max_per_ip or v_global_count >= p_max_global then
    return 'rate_limited';
  end if;

  insert into public.waitlist_signups (email, first_name, consent_at, consent_text, source)
    values (lower(btrim(p_email)), nullif(btrim(p_first_name), ''), now(), p_consent_text, p_source)
    on conflict (email) do nothing
    returning id into v_id;

  return case when v_id is null then 'duplicate' else 'joined' end;
end;
$$;

-- -----------------------------------------------------------------------------
-- Signups per bucket ('day' | 'week' | 'month') in the owner's time zone,
-- including empty buckets, for the most recent p_buckets buckets.
-- -----------------------------------------------------------------------------

create or replace function public.waitlist_trend(p_bucket text, p_tz text, p_buckets integer)
returns table (bucket_start date, signups integer)
language sql
stable
set search_path = public
as $$
  with bounds as (
    select
      (date_trunc(p_bucket, now() at time zone p_tz))::date as last_bucket,
      case p_bucket when 'day' then interval '1 day' when 'week' then interval '1 week' else interval '1 month' end as step
  ),
  series as (
    select generate_series(b.last_bucket - b.step * (greatest(p_buckets, 1) - 1), b.last_bucket, b.step)::date as bucket_start
    from bounds b
  ),
  counts as (
    select (date_trunc(p_bucket, s.created_at at time zone p_tz))::date as bucket_start, count(*)::integer as signups
    from public.waitlist_signups s
    group by 1
  )
  select series.bucket_start, coalesce(counts.signups, 0)
  from series left join counts using (bucket_start)
  order by series.bucket_start;
$$;

-- -----------------------------------------------------------------------------
-- Security: server-only tables and functions
-- -----------------------------------------------------------------------------

alter table public.waitlist_signups enable row level security;
alter table public.waitlist_attempts enable row level security;

revoke all on public.waitlist_signups from anon, authenticated;
revoke all on public.waitlist_attempts from anon, authenticated;
grant all on public.waitlist_signups to service_role;
grant all on public.waitlist_attempts to service_role;

revoke all on function public.waitlist_register(text, text, text, text, text, integer, interval, integer, interval) from public, anon, authenticated;
revoke all on function public.waitlist_trend(text, text, integer) from public, anon, authenticated;
grant execute on function public.waitlist_register(text, text, text, text, text, integer, interval, integer, interval) to service_role;
grant execute on function public.waitlist_trend(text, text, integer) to service_role;
