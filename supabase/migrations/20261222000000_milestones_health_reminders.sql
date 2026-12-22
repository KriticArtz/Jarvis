-- =============================================================================
-- Saved milestones, manual health entries, personal reminders and
-- monthly / annual reflections.
--
--   saved_milestones  moments the user chose to keep: a goal milestone they
--                     reached, a mountain stage, or a personal note. Derived
--                     milestones (quarter marks, stages) are still computed
--                     from progress; saving one stores the user's record of it.
--   health_entries    health information the user types in themselves (sleep,
--                     activity, recovery). Works with no device connected and
--                     is always shown as "logged by you", never as synced.
--   reminders         reminders the user sets for themselves. They show in the
--                     app; delivery by text, email or push is not built yet.
--   period_reviews    the user's own reflection on a finished month or year
--                     (the numbers beside it are computed, never stored).
--
-- Everything is user-scoped, readable and writable only by its owner, and
-- deleted with the account (auth.users cascade).
-- =============================================================================

create table public.saved_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  kind text not null default 'personal' check (kind in ('goal', 'stage', 'personal')),
  title text not null check (char_length(title) between 1 and 140),
  note text check (char_length(note) <= 1000),
  achieved_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index saved_milestones_user_idx on public.saved_milestones (user_id, achieved_on desc);
-- A derived milestone (e.g. "Read · 50%") is saved once.
create unique index saved_milestones_once on public.saved_milestones (user_id, kind, title) where kind <> 'personal';

create table public.health_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  kind text not null check (kind in ('sleep', 'activity', 'recovery')),
  -- sleep
  sleep_minutes integer check (sleep_minutes between 0 and 1440),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  -- activity
  activity_type text check (char_length(activity_type) <= 40),
  active_minutes integer check (active_minutes between 0 and 1440),
  steps integer check (steps between 0 and 200000),
  -- recovery
  energy smallint check (energy between 1 and 5),
  soreness smallint check (soreness between 1 and 5),
  stress smallint check (stress between 1 and 5),
  resting_heart_rate smallint check (resting_heart_rate between 25 and 220),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'sleep' and sleep_minutes is not null)
    or (kind = 'activity' and (active_minutes is not null or steps is not null))
    or (kind = 'recovery' and (energy is not null or soreness is not null or stress is not null or resting_heart_rate is not null))
  )
);
create index health_entries_user_date_idx on public.health_entries (user_id, entry_date desc);
create trigger health_entries_updated_at before update on public.health_entries
  for each row execute function public.set_updated_at();

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  remind_at time not null,
  -- ISO weekdays, 1 = Monday … 7 = Sunday
  days_of_week smallint[] not null default '{1,2,3,4,5,6,7}'
    check (cardinality(days_of_week) between 1 and 7 and days_of_week <@ '{1,2,3,4,5,6,7}'),
  goal_id uuid references public.goals (id) on delete set null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reminders_user_idx on public.reminders (user_id);
create trigger reminders_updated_at before update on public.reminders
  for each row execute function public.set_updated_at();

create table public.period_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null check (period in ('month', 'year')),
  period_start date not null,
  went_well text check (char_length(went_well) <= 2000),
  to_change text check (char_length(to_change) <= 2000),
  focus_next text check (char_length(focus_next) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period, period_start)
);
create trigger period_reviews_updated_at before update on public.period_reviews
  for each row execute function public.set_updated_at();

alter table public.saved_milestones enable row level security;
alter table public.health_entries enable row level security;
alter table public.reminders enable row level security;
alter table public.period_reviews enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['saved_milestones', 'health_entries', 'reminders', 'period_reviews']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete_own', t);
  end loop;
end $$;

-- A milestone or reminder may only point at the user's own goal.
create policy "saved_milestones_goal_owned" on public.saved_milestones as restrictive
  for all to authenticated
  using (true)
  with check (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())));
create policy "reminders_goal_owned" on public.reminders as restrictive
  for all to authenticated
  using (true)
  with check (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())));

grant select, insert, update, delete on public.saved_milestones, public.health_entries, public.reminders, public.period_reviews to authenticated;
grant all on public.saved_milestones, public.health_entries, public.reminders, public.period_reviews to service_role;
