-- =============================================================================
-- Free and Pro plans
--   * subscriptions   — who has Pro, from which store (Stripe on the web,
--                        App Store and Google Play through RevenueCat, or a
--                        manual grant). Written only by the server from
--                        verified webhooks; people can read their own rows.
--   * billing_events  — webhook ids already handled (idempotency). Server-only.
--   * usage_alerts    — one row per person per month whose AI spend passed
--                        the alert line (owner follow-up). Server-only.
--   * ai_cost_since() — sums for the usage meter and the global budget cap.
-- Nothing here changes existing tables or data.
-- =============================================================================

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('stripe', 'app_store', 'play_store', 'manual')),
  status text not null check (status in ('active', 'past_due', 'canceled', 'expired', 'refunded', 'incomplete')),
  interval text check (interval in ('month', 'year')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  -- Stripe customer id / RevenueCat app user id
  provider_customer_id text check (char_length(provider_customer_id) <= 200),
  -- Stripe subscription id / store original transaction id
  provider_subscription_id text not null check (char_length(provider_subscription_id) between 1 and 200),
  product_id text check (char_length(product_id) <= 200),
  -- First payment of this subscription (the money-back window counts from here)
  started_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, provider_subscription_id)
);

create index subscriptions_user_idx on public.subscriptions (user_id);
create index subscriptions_customer_idx on public.subscriptions (source, provider_customer_id);

create table public.billing_events (
  provider text not null check (provider in ('stripe', 'revenuecat')),
  event_id text not null check (char_length(event_id) between 1 and 200),
  event_type text check (char_length(event_type) <= 100),
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);

create table public.usage_alerts (
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null,
  kind text not null check (kind in ('ai_cost')),
  amount_usd numeric(12, 6),
  created_at timestamptz not null default now(),
  primary key (user_id, month, kind)
);

-- Estimated AI spend since a moment: one person (uid) or everyone (uid null).
create or replace function public.ai_cost_since(since timestamptz, uid uuid default null)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(estimated_cost_usd), 0)
  from public.ai_usage_events
  where created_at >= since
    and (uid is null or user_id = uid);
$$;

-- Texts since a moment, for everyone, both ways (Twilio bills each):
-- texts sent (not test mode) plus texts received.
create or replace function public.texts_sent_since(since timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.notifications
      where created_at >= since and channel = 'sms' and status in ('queued', 'sent'))
    + (select count(*) from public.inbound_messages where created_at >= since);
$$;

-- -----------------------------------------------------------------------------
-- Security
-- -----------------------------------------------------------------------------

alter table public.subscriptions enable row level security;
alter table public.billing_events enable row level security;
alter table public.usage_alerts enable row level security;

revoke all on public.subscriptions, public.billing_events, public.usage_alerts from anon, authenticated;
grant all on public.subscriptions, public.billing_events, public.usage_alerts to service_role;
-- People can see their own plan; only the server writes it.
grant select on public.subscriptions to authenticated;
create policy "subscriptions: read own" on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));

revoke all on function public.ai_cost_since(timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.texts_sent_since(timestamptz) from public, anon, authenticated;
grant execute on function public.ai_cost_since(timestamptz, uuid) to service_role;
grant execute on function public.texts_sent_since(timestamptz) to service_role;

create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();
