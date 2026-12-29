-- =============================================================================
-- Push notifications (phone app and web browsers).
--
--   push_devices   one row per device that turned push on: an Expo push token
--                  (iOS / Android app) or a Web Push subscription (browser).
--                  Written only by the server after it verified who the user
--                  is; the user can see their own devices.
--
-- Push deliveries are recorded in public.notifications (channel 'push') so the
-- same history, dedupe keys and "Recently sent" list cover every channel.
-- User reminders (public.reminders) can now be delivered by push: kind 'reminder'.
-- =============================================================================

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('expo', 'web')),
  -- Expo push token ("ExponentPushToken[...]") or the Web Push endpoint URL.
  token text not null check (char_length(token) between 10 and 1000),
  -- Web Push encryption keys (null for Expo).
  p256dh text check (char_length(p256dh) <= 200),
  auth_secret text check (char_length(auth_secret) <= 100),
  platform text not null check (platform in ('ios', 'android', 'web')),
  label text check (char_length(label) <= 80),
  failures smallint not null default 0,
  last_error text check (char_length(last_error) <= 300),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- A device belongs to whoever registered it last (shared phone, new account).
  unique (token),
  check (kind <> 'web' or (p256dh is not null and auth_secret is not null))
);

create index push_devices_user_idx on public.push_devices (user_id);

alter table public.push_devices enable row level security;

create policy push_devices_select_own on public.push_devices
  for select to authenticated using (user_id = (select auth.uid()));

-- Server-only writes (service role); users may only look at their own devices.
revoke all on public.push_devices from anon, authenticated;
grant select on public.push_devices to authenticated;

-- History: push joins SMS in public.notifications; user reminders get a kind.
alter table public.notifications drop constraint if exists notifications_channel_check;
alter table public.notifications add constraint notifications_channel_check check (channel in ('sms', 'push'));
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('morning_checkin', 'task_reminder', 'evening_checkin', 'assistant_reply', 'test', 'system', 'reminder'));
