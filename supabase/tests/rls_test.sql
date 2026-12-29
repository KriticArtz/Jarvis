-- RLS isolation checks, run against a local Postgres with local_auth_stub.sql.
-- Every failed expectation raises an exception (psql -v ON_ERROR_STOP=1).
\set ON_ERROR_STOP 1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');

-- Signup trigger created profile + preferences
do $$ begin
  if (select count(*) from public.profiles) <> 2 then raise exception 'profiles not created by trigger'; end if;
  if (select count(*) from public.notification_preferences) <> 2 then raise exception 'prefs not created by trigger'; end if;
end $$;

-- Act as user A
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

insert into public.goals (id, user_id, title, category, goal_type, target_value, target_unit, period)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Work out', 'fitness', 'recurring', 4, 'times', 'week');

update public.profiles set display_name = 'Alex', timezone = 'America/Chicago'
  where id = '00000000-0000-0000-0000-00000000000a';

-- A cannot set phone_verified_at (column privilege)
do $$ begin
  begin
    update public.profiles set phone_verified_at = now() where id = '00000000-0000-0000-0000-00000000000a';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A cannot insert a goal for B
do $$ begin
  begin
    insert into public.goals (user_id, title, goal_type, period) values ('00000000-0000-0000-0000-00000000000b', 'x', 'recurring', 'week');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A cannot write notifications (server-only)
do $$ begin
  begin
    insert into public.notifications (user_id, kind, body) values ('00000000-0000-0000-0000-00000000000a', 'test', 'hi');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Act as user B
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);

do $$ begin
  if (select count(*) from public.goals) <> 0 then raise exception 'B can see A goals'; end if;
  if (select count(*) from public.habits) <> 0 then raise exception 'B can see A habits via view'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'B sees other profiles'; end if;
end $$;

-- B cannot attach progress to A's goal
do $$ begin
  begin
    insert into public.goal_progress (user_id, goal_id, amount, logged_for)
    values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000a', 1, current_date);
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B cannot link a task to A's goal
do $$ begin
  begin
    insert into public.tasks (user_id, goal_id, title, task_date)
    values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000a', 'steal', current_date);
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B updating A's goal affects 0 rows
update public.goals set title = 'hacked' where id = '10000000-0000-0000-0000-00000000000a';

-- anon sees nothing
reset role;
set role anon;
do $$ begin
  begin
    perform count(*) from public.goals;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin
  if (select title from public.goals where id = '10000000-0000-0000-0000-00000000000a') <> 'Work out' then
    raise exception 'B modified A goal';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 1 (production safety) checks
-- ---------------------------------------------------------------------------

-- Server-only tables: authenticated users can neither read nor write them.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  begin
    perform count(*) from public.phone_verifications;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.phone_verifications (user_id, phone, provider, expires_at)
    values ('00000000-0000-0000-0000-00000000000a', '+15551234567', 'test', now() + interval '10 minutes');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.ai_usage_events;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.ai_usage_events (user_id, feature, model, status)
    values ('00000000-0000-0000-0000-00000000000a', 'chat', 'x', 'ok');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Changing the phone number clears verification (set by the server, changed by the user).
update public.profiles set phone = '+15551234567', phone_verified_at = now() where id = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.profiles set phone = '+15557654321' where id = '00000000-0000-0000-0000-00000000000a';
reset role;
do $$ begin
  if (select phone_verified_at from public.profiles where id = '00000000-0000-0000-0000-00000000000a') is not null then
    raise exception 'phone change did not clear phone_verified_at';
  end if;
end $$;
-- Saving the same number again keeps verification.
update public.profiles set phone_verified_at = now() where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set phone = '+15557654321', display_name = 'Alex' where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  if (select phone_verified_at from public.profiles where id = '00000000-0000-0000-0000-00000000000a') is null then
    raise exception 'unchanged phone cleared phone_verified_at';
  end if;
end $$;

-- Account deletion removes every row belonging to the user.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'c@example.com');
insert into public.goals (id, user_id, title, goal_type, period) values ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'Read', 'recurring', 'week');
insert into public.tasks (user_id, goal_id, title, task_date) values ('00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000c', 't', current_date);
insert into public.goal_progress (user_id, goal_id, logged_for) values ('00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000c', current_date);
insert into public.conversations (id, user_id) values ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c');
insert into public.conversation_messages (conversation_id, user_id, role, content) values ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'user', 'hi');
insert into public.notifications (user_id, kind, body) values ('00000000-0000-0000-0000-00000000000c', 'test', 'hi');
insert into public.inbound_messages (user_id, provider, provider_message_id, from_number, body) values ('00000000-0000-0000-0000-00000000000c', 'twilio', 'SMc', '+15550000000', 'private text');
insert into public.phone_verifications (user_id, phone, provider, expires_at) values ('00000000-0000-0000-0000-00000000000c', '+15550000000', 'test', now());
insert into public.ai_usage_events (user_id, feature, model, status) values ('00000000-0000-0000-0000-00000000000c', 'chat', 'm', 'ok');
insert into public.user_memories (user_id, content) values ('00000000-0000-0000-0000-00000000000c', 'note');

delete from auth.users where id = '00000000-0000-0000-0000-00000000000c';

do $$
declare
  t text;
  n int;
begin
  foreach t in array array[
    'profiles', 'notification_preferences', 'goals', 'tasks', 'goal_progress', 'conversations',
    'conversation_messages', 'notifications', 'inbound_messages', 'phone_verifications',
    'ai_usage_events', 'user_memories'
  ]
  loop
    execute format('select count(*) from public.%I where %s = %L', t,
      case when t = 'profiles' then 'id' else 'user_id' end, '00000000-0000-0000-0000-00000000000c') into n;
    if n <> 0 then raise exception 'account deletion left % row(s) in %', n, t; end if;
  end loop;
  if exists (select 1 from public.inbound_messages where provider_message_id = 'SMc') then
    raise exception 'inbound message survived account deletion';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 2: assistant_actions
-- ---------------------------------------------------------------------------
insert into public.conversations (id, user_id) values ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.conversations (id, user_id) values ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a');
insert into public.assistant_actions (user_id, conversation_id, tool, status, result)
  values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 'create_task', 'succeeded',
          '{"v":1,"kind":"task","action":"created","title":"Workout","when":null,"durationMinutes":45,"previous":null}');
do $$ begin
  -- Phase 4B: a result must be a JSON object
  begin
    insert into public.assistant_actions (user_id, conversation_id, tool, status, result)
      values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 'x', 'succeeded', '"<b>not a card</b>"');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
  -- cannot write an action for another user
  begin
    insert into public.assistant_actions (user_id, tool, status) values ('00000000-0000-0000-0000-00000000000b', 'x', 'succeeded');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  -- cannot attach an action to another user's conversation
  begin
    insert into public.assistant_actions (user_id, conversation_id, tool, status)
      values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000b', 'x', 'pending_confirmation');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  -- cannot delete audit rows
  begin
    delete from public.assistant_actions;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from public.assistant_actions) <> 0 then raise exception 'B can see A assistant actions'; end if;
end $$;
update public.assistant_actions set status = 'cancelled', result = '{}'::jsonb;
reset role;
do $$ begin
  if (select status from public.assistant_actions where tool = 'create_task') <> 'succeeded' then
    raise exception 'B modified A assistant action';
  end if;
  if (select result->>'title' from public.assistant_actions where tool = 'create_task') is distinct from 'Workout' then
    raise exception 'B modified A assistant action result';
  end if;
end $$;
-- deleted with the account
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  if exists (select 1 from public.assistant_actions) then raise exception 'assistant actions survived account deletion'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 3A: personalization columns on profiles
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000d', 'd@example.com'),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.com');
do $$ begin
  -- New and existing users start with no preferences (the app applies defaults)
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000d'
             and (assistant_name is not null or assistant_personality is not null or theme is not null or appearance is not null)) then
    raise exception 'personalization should default to null';
  end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
update public.profiles set assistant_name = 'Nova', assistant_personality = 'tough_love', theme = 'violet', appearance = 'dark'
  where id = '00000000-0000-0000-0000-00000000000d';
do $$ begin
  if (select assistant_name from public.profiles where id = '00000000-0000-0000-0000-00000000000d') is distinct from 'Nova' then
    raise exception 'D could not save own personalization';
  end if;
  begin
    update public.profiles set theme = 'neon' where id = '00000000-0000-0000-0000-00000000000d';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
  if (select appearance from public.profiles where id = '00000000-0000-0000-0000-00000000000d') is distinct from 'dark' then
    raise exception 'D could not save own appearance';
  end if;
  begin
    update public.profiles set appearance = 'dim' where id = '00000000-0000-0000-0000-00000000000d';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set assistant_personality = 'sarcastic' where id = '00000000-0000-0000-0000-00000000000d';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set assistant_name = '' where id = '00000000-0000-0000-0000-00000000000d';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set assistant_name = 'A name that is far too long for this' where id = '00000000-0000-0000-0000-00000000000d';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
end $$;
-- D cannot change E's preferences (RLS: 0 rows touched)
update public.profiles set assistant_name = 'Hacked', theme = 'rose', appearance = 'light' where id = '00000000-0000-0000-0000-00000000000e';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
do $$ begin
  if (select count(*) from public.profiles where assistant_name = 'Nova') <> 0 then raise exception 'E can see D personalization'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000e' and (assistant_name is not null or theme is not null or appearance is not null)) then
    raise exception 'D modified E personalization';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Integrations: calendar + fitness (sensitive data, server-written only)
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000f', 'f@example.com'),
  ('00000000-0000-0000-0000-000000000010', 'g@example.com');
-- The server (service role / owner) writes connections, credentials and data.
insert into public.integration_connections (id, user_id, provider, kind) values
  ('40000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-00000000000f', 'google_calendar', 'calendar'),
  ('41000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-00000000000f', 'apple_health', 'fitness'),
  ('40000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000010', 'google_calendar', 'calendar');
insert into public.integration_credentials (connection_id, user_id, access_token_enc, refresh_token_enc) values
  ('40000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-00000000000f', 'v1.enc-access', 'v1.enc-refresh');
insert into public.calendar_events (user_id, connection_id, provider, provider_event_id, calendar_id, title, starts_at, ends_at) values
  ('00000000-0000-0000-0000-00000000000f', '40000000-0000-0000-0000-00000000000f', 'google_calendar', 'evt1', 'primary', 'Dentist', now(), now() + interval '1 hour'),
  ('00000000-0000-0000-0000-000000000010', '40000000-0000-0000-0000-000000000010', 'google_calendar', 'evt1', 'primary', 'G meeting', now(), now() + interval '1 hour');
insert into public.fitness_daily_summaries (user_id, connection_id, provider, summary_date, steps) values
  ('00000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', 'apple_health', current_date, 8000);
insert into public.fitness_workouts (user_id, connection_id, provider, provider_workout_id, activity_type, started_at, ended_at, duration_minutes) values
  ('00000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', 'apple_health', 'w1', 'running', now() - interval '30 minutes', now(), 30);
do $$ begin
  -- the same provider event id for two users is fine (idempotency key is per user)
  if (select count(*) from public.calendar_events where provider_event_id = 'evt1') <> 2 then raise exception 'per-user event keys'; end if;
  -- a duplicate for the same user is rejected (syncs upsert on this key)
  begin
    insert into public.calendar_events (user_id, connection_id, provider, provider_event_id, calendar_id, title, starts_at, ends_at)
      values ('00000000-0000-0000-0000-00000000000f', '40000000-0000-0000-0000-00000000000f', 'google_calendar', 'evt1', 'primary', 'dup', now(), now());
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when unique_violation then null;
  end;
  -- provider/kind must match
  begin
    insert into public.integration_connections (user_id, provider, kind) values ('00000000-0000-0000-0000-00000000000f', 'health_connect', 'calendar');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
do $$ begin
  -- F sees only F's data
  if (select count(*) from public.calendar_events) <> 1 then raise exception 'F sees other users calendar events'; end if;
  if (select count(*) from public.integration_connections) <> 2 then raise exception 'F connections visibility'; end if;
  if (select count(*) from public.fitness_daily_summaries) <> 1 then raise exception 'F fitness visibility'; end if;
  if (select count(*) from public.fitness_workouts) <> 1 then raise exception 'F workouts visibility'; end if;
  -- tokens are never readable through the API, not even your own
  begin
    perform 1 from public.integration_credentials;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  -- no client writes: events, fitness data, connections
  begin
    insert into public.calendar_events (user_id, connection_id, provider, provider_event_id, calendar_id, title, starts_at, ends_at)
      values ('00000000-0000-0000-0000-00000000000f', '40000000-0000-0000-0000-00000000000f', 'google_calendar', 'x', 'primary', 'x', now(), now());
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.calendar_events set title = 'changed';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  -- Calendar phase 2 metadata is server-written too (a client can't make an invited event "editable").
  begin
    update public.calendar_events set is_organizer = true, color_id = '1';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.calendar_events where is_organizer and attendee_count = 0 and color_id is null and recurring_event_id is null) <> 1 then
    raise exception 'calendar phase 2 column defaults';
  end if;
  begin
    insert into public.fitness_daily_summaries (user_id, connection_id, provider, summary_date, steps)
      values ('00000000-0000-0000-0000-00000000000f', '41000000-0000-0000-0000-00000000000f', 'apple_health', current_date - 1, 1);
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.integration_connections set status = 'connected', last_error = null;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.fitness_workouts;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000010', false);
do $$ begin
  if (select count(*) from public.calendar_events where title = 'Dentist') <> 0 then raise exception 'G sees F calendar'; end if;
  if (select count(*) from public.fitness_daily_summaries) <> 0 then raise exception 'G sees F fitness'; end if;
  if (select count(*) from public.fitness_workouts) <> 0 then raise exception 'G sees F workouts'; end if;
  if (select count(*) from public.integration_connections) <> 1 then raise exception 'G connections visibility'; end if;
end $$;
set role anon;
do $$ begin
  begin
    perform 1 from public.calendar_events;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- Calendar phase 2 column constraints
do $$ begin
  begin
    update public.calendar_events set color_id = 'red' where user_id = '00000000-0000-0000-0000-00000000000f';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
  begin
    update public.calendar_events set attendee_count = -1 where user_id = '00000000-0000-0000-0000-00000000000f';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
end $$;
-- Disconnecting (deleting the connection) removes its tokens and data
delete from public.integration_connections where id = '41000000-0000-0000-0000-00000000000f';
do $$ begin
  if exists (select 1 from public.fitness_daily_summaries where user_id = '00000000-0000-0000-0000-00000000000f') then raise exception 'fitness data survived disconnect'; end if;
  if exists (select 1 from public.fitness_workouts where user_id = '00000000-0000-0000-0000-00000000000f') then raise exception 'workouts survived disconnect'; end if;
end $$;
delete from public.integration_connections where id = '40000000-0000-0000-0000-000000000010';
do $$ begin
  if exists (select 1 from public.calendar_events where user_id = '00000000-0000-0000-0000-000000000010') then raise exception 'events survived disconnect'; end if;
end $$;
-- Account deletion removes everything
delete from auth.users where id = '00000000-0000-0000-0000-00000000000f';
do $$ begin
  if exists (select 1 from public.integration_connections where user_id = '00000000-0000-0000-0000-00000000000f')
     or exists (select 1 from public.integration_credentials where user_id = '00000000-0000-0000-0000-00000000000f')
     or exists (select 1 from public.calendar_events where user_id = '00000000-0000-0000-0000-00000000000f') then
    raise exception 'integration data survived account deletion';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Email accountability
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000011', 'g@example.com'),
  ('00000000-0000-0000-0000-000000000012', 'h@example.com');
insert into public.conversations (id, user_id, channel) values ('50000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', 'email');
insert into public.email_outbound (id, user_id, conversation_id, kind, to_email, subject, body, reply_token, dedupe_key)
  values ('51000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000011', '50000000-0000-0000-0000-000000000011',
          'check_in', 'g@example.com', 'Still on?', 'Hey', repeat('a', 40), 'check_in:1');
insert into public.email_inbound (provider, provider_email_id, user_id, conversation_id, outbound_id, from_email, body)
  values ('resend', 'em_1', '00000000-0000-0000-0000-000000000011', '50000000-0000-0000-0000-000000000011',
          '51000000-0000-0000-0000-000000000011', 'g@example.com', 'private reply');
do $$ begin
  -- email check-ins default OFF
  if (select email_enabled from public.notification_preferences where user_id = '00000000-0000-0000-0000-000000000011') then
    raise exception 'email should default to off';
  end if;
  -- duplicate send / duplicate delivery are rejected by the database
  begin
    insert into public.email_outbound (user_id, kind, to_email, subject, body, reply_token, dedupe_key)
      values ('00000000-0000-0000-0000-000000000011', 'check_in', 'g@example.com', 's', 'b', repeat('b', 40), 'check_in:1');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when unique_violation then null;
  end;
  begin
    insert into public.email_inbound (provider, provider_email_id) values ('resend', 'em_1');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when unique_violation then null;
  end;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
-- the owner can turn email on for themselves and read their own sent emails
update public.notification_preferences set email_enabled = true where user_id = '00000000-0000-0000-0000-000000000011';
do $$ begin
  if (select count(*) from public.email_outbound) <> 1 then raise exception 'G cannot read own sent emails'; end if;
  -- but cannot write email records or read the inbound log
  begin
    insert into public.email_outbound (user_id, kind, to_email, subject, body, reply_token, dedupe_key)
      values ('00000000-0000-0000-0000-000000000011', 'test', 'x@example.com', 's', 'b', repeat('c', 40), 'x');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.email_outbound set to_email = 'x@example.com';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.email_inbound;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
update public.notification_preferences set email_enabled = true where user_id = '00000000-0000-0000-0000-000000000011';
do $$ begin
  if (select count(*) from public.email_outbound) <> 0 then raise exception 'H can see G emails'; end if;
end $$;
reset role;
do $$ begin
  if not (select email_enabled from public.notification_preferences where user_id = '00000000-0000-0000-0000-000000000011') then
    raise exception 'G could not enable email';
  end if;
  if (select email_enabled from public.notification_preferences where user_id = '00000000-0000-0000-0000-000000000012') then
    raise exception 'H changed state it does not own';
  end if;
end $$;
set role anon;
do $$ begin
  begin
    perform 1 from public.email_outbound;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- deleted with the account
delete from auth.users where id = '00000000-0000-0000-0000-000000000011';
do $$ begin
  if exists (select 1 from public.email_outbound where user_id = '00000000-0000-0000-0000-000000000011')
     or exists (select 1 from public.email_inbound where provider_email_id = 'em_1') then
    raise exception 'email data survived account deletion';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Money: Plaid-derived data is read-only for users; settings are owner-only;
-- tokens are unreachable; everything goes with the account.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000021', 'm1@example.com'),
  ('00000000-0000-0000-0000-000000000022', 'm2@example.com');
-- Server (service role) writes the synced data.
insert into public.financial_connections (id, user_id, item_id, institution_name)
  values ('40000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'item-m1', 'Chase');
insert into public.financial_credentials (connection_id, user_id, access_token_enc)
  values ('40000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'v1.sealed');
insert into public.financial_accounts (id, user_id, connection_id, provider_account_id, name, type, current_balance)
  values ('41000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000021', 'acc-1', 'Checking', 'depository', 3240);
insert into public.financial_transactions (user_id, connection_id, account_id, provider_transaction_id, date, name, merchant_key, amount, category)
  values ('00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000021', '41000000-0000-0000-0000-000000000021', 'tx-1', current_date, 'NETFLIX.COM', 'netflix', -15.49, 'subscriptions');
insert into public.recurring_payments (id, user_id, pattern_key, merchant_key, merchant_name, category, frequency, average_amount, last_amount, last_date, occurrences, confidence)
  values ('42000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000021', 'netflix:monthly:12', 'netflix', 'Netflix', 'subscriptions', 'monthly', 15.49, 15.49, current_date, 6, 0.9);
-- M2 has an account too (for the cross-user goal check).
insert into public.financial_connections (id, user_id, item_id) values ('40000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000022', 'item-m2');
insert into public.financial_accounts (id, user_id, connection_id, provider_account_id, name, type)
  values ('41000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000022', '40000000-0000-0000-0000-000000000022', 'acc-2', 'Savings', 'depository');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000021', false);
-- Owner reads their own data…
do $$ begin
  if (select count(*) from public.financial_transactions) <> 1 then raise exception 'M1 cannot read own transactions'; end if;
  if (select count(*) from public.financial_accounts) <> 1 then raise exception 'M1 sees other accounts'; end if;
end $$;
-- …can record a review decision, set goals/budget/income…
update public.recurring_payments set decision = 'review' where id = '42000000-0000-0000-0000-000000000021';
insert into public.financial_goals (user_id, name, target_amount, current_amount, monthly_contribution, account_id)
  values ('00000000-0000-0000-0000-000000000021', 'Emergency fund', 10000, 3200, 750, '41000000-0000-0000-0000-000000000021');
insert into public.financial_budgets (user_id, category, monthly_amount) values ('00000000-0000-0000-0000-000000000021', 'total', 2400);
insert into public.financial_income_profile (user_id, gross_monthly_income) values ('00000000-0000-0000-0000-000000000021', 3000);
-- …but cannot write bank data, change amounts, read tokens, or point a goal at someone else's account.
do $$ begin
  begin
    insert into public.financial_transactions (user_id, connection_id, account_id, provider_transaction_id, date, name, merchant_key, amount, category)
      values ('00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000021', '41000000-0000-0000-0000-000000000021', 'tx-fake', current_date, 'x', 'x', 1000000, 'income');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.recurring_payments set average_amount = 1 where id = '42000000-0000-0000-0000-000000000021';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.financial_credentials;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.financial_goals (user_id, name, target_amount, account_id)
      values ('00000000-0000-0000-0000-000000000021', 'Sneaky', 100, '41000000-0000-0000-0000-000000000022');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Bank-synced rows stay untouchable even though manual rows are writable (RLS filters them out).
update public.financial_accounts set current_balance = 1000000;
delete from public.financial_transactions;
update public.financial_transactions set amount = 1000000;
do $$ begin
  if (select current_balance from public.financial_accounts where id = '41000000-0000-0000-0000-000000000021') <> 3240 then raise exception 'M1 changed a bank balance'; end if;
  if (select count(*) from public.financial_transactions) <> 1 then raise exception 'M1 deleted a bank transaction'; end if;
  if (select amount from public.financial_transactions limit 1) <> -15.49 then raise exception 'M1 changed a bank transaction'; end if;
end $$;
-- Manual tracking: one manual connection of their own, accounts and entries under it.
insert into public.financial_connections (id, user_id, provider, item_id, institution_name)
  values ('40000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021', 'manual', 'manual:00000000-0000-0000-0000-000000000021', 'Added by you');
insert into public.financial_accounts (id, user_id, connection_id, provider_account_id, name, type, current_balance)
  values ('41000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000031', 'm-1', 'Cash', 'depository', 200);
update public.financial_accounts set current_balance = 150 where id = '41000000-0000-0000-0000-000000000031';
insert into public.financial_transactions (id, user_id, connection_id, account_id, provider_transaction_id, date, name, merchant_key, amount, category, entry_source)
  values ('43000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000031', '41000000-0000-0000-0000-000000000031', 'manual:1', current_date, 'Lunch', 'lunch', -12, 'dining', 'manual');
update public.financial_transactions set category = 'groceries' where id = '43000000-0000-0000-0000-000000000031';
do $$ begin
  if (select current_balance from public.financial_accounts where id = '41000000-0000-0000-0000-000000000031') <> 150 then raise exception 'M1 cannot update a manual balance'; end if;
  if (select category from public.financial_transactions where id = '43000000-0000-0000-0000-000000000031') <> 'groceries' then raise exception 'M1 cannot edit a manual entry'; end if;
  -- A second manual connection, someone else's manual id, a plaid row, a forged source or a foreign account are all refused.
  begin
    insert into public.financial_connections (user_id, provider, item_id) values ('00000000-0000-0000-0000-000000000021', 'plaid', 'forged-item');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.financial_connections (user_id, provider, item_id) values ('00000000-0000-0000-0000-000000000021', 'manual', 'manual:00000000-0000-0000-0000-000000000022');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.financial_connections (user_id, provider, item_id) values ('00000000-0000-0000-0000-000000000021', 'manual', 'manual:00000000-0000-0000-0000-000000000021');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when unique_violation then null;
  end;
  begin
    insert into public.financial_accounts (user_id, connection_id, provider_account_id, name, type)
      values ('00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000021', 'forged', 'Forged', 'depository');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.financial_transactions (user_id, connection_id, account_id, provider_transaction_id, date, name, merchant_key, amount, category, entry_source)
      values ('00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000031', '41000000-0000-0000-0000-000000000031', 'manual:2', current_date, 'x', 'x', 5, 'income', 'bank');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.financial_transactions (user_id, connection_id, account_id, provider_transaction_id, date, name, merchant_key, amount, category, entry_source)
      values ('00000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000031', '41000000-0000-0000-0000-000000000021', 'manual:3', current_date, 'x', 'x', 5, 'income', 'manual');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.financial_transactions set merchant_website = 'https://evil.example' where id = '43000000-0000-0000-0000-000000000031';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Another user sees and changes nothing of M1's.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000022', false);
do $$ begin
  if (select count(*) from public.financial_transactions) <> 0
     or (select count(*) from public.recurring_payments) <> 0
     or (select count(*) from public.financial_goals) <> 0
     or (select count(*) from public.financial_budgets) <> 0
     or (select count(*) from public.financial_income_profile) <> 0
     or (select count(*) from public.financial_connections) <> 1 then
    raise exception 'M2 can see M1 money data';
  end if;
end $$;
update public.recurring_payments set decision = 'cancel';
update public.financial_goals set target_amount = 1;
delete from public.financial_budgets;
update public.financial_transactions set amount = 1;
delete from public.financial_transactions;
update public.financial_accounts set current_balance = 1;
delete from public.financial_accounts where user_id = '00000000-0000-0000-0000-000000000021';
set role anon;
do $$ begin
  begin
    perform 1 from public.financial_transactions;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  if (select decision from public.recurring_payments where id = '42000000-0000-0000-0000-000000000021') <> 'review' then raise exception 'M2 changed M1 recurring'; end if;
  if (select target_amount from public.financial_goals where user_id = '00000000-0000-0000-0000-000000000021') <> 10000 then raise exception 'M2 changed M1 goal'; end if;
  if (select count(*) from public.financial_budgets where user_id = '00000000-0000-0000-0000-000000000021') <> 1 then raise exception 'M2 deleted M1 budget'; end if;
  if (select amount from public.financial_transactions where id = '43000000-0000-0000-0000-000000000031') <> -12 then raise exception 'M2 changed M1 manual entry'; end if;
  if (select current_balance from public.financial_accounts where id = '41000000-0000-0000-0000-000000000031') <> 150 then raise exception 'M2 changed M1 manual account'; end if;
end $$;
-- Disconnecting an institution removes its accounts and transactions; deleting the account removes everything.
delete from public.financial_connections where id = '40000000-0000-0000-0000-000000000021';
do $$ begin
  if exists (select 1 from public.financial_transactions where connection_id = '40000000-0000-0000-0000-000000000021')
     or exists (select 1 from public.financial_credentials where user_id = '00000000-0000-0000-0000-000000000021') then
    raise exception 'bank data survived disconnect';
  end if;
  if (select account_id from public.financial_goals where user_id = '00000000-0000-0000-0000-000000000021') is not null then
    raise exception 'goal kept a deleted account';
  end if;
end $$;
delete from auth.users where id = '00000000-0000-0000-0000-000000000021';
do $$ begin
  if exists (select 1 from public.financial_goals where user_id = '00000000-0000-0000-0000-000000000021')
     or exists (select 1 from public.recurring_payments where user_id = '00000000-0000-0000-0000-000000000021')
     or exists (select 1 from public.financial_income_profile where user_id = '00000000-0000-0000-0000-000000000021') then
    raise exception 'money data survived account deletion';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Saved milestones, manual health entries, reminders: own rows only, and
-- never linked to someone else's goal.
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000031', 'h1@example.com'),
  ('00000000-0000-0000-0000-000000000032', 'h2@example.com');
insert into public.goals (id, user_id, title, goal_type, period) values
  ('50000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000032', 'Theirs', 'recurring', 'week');
insert into public.health_entries (user_id, entry_date, kind, sleep_minutes)
  values ('00000000-0000-0000-0000-000000000032', current_date, 'sleep', 400);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000031', false);
insert into public.health_entries (user_id, entry_date, kind, sleep_minutes, sleep_quality)
  values ('00000000-0000-0000-0000-000000000031', current_date, 'sleep', 450, 4);
insert into public.saved_milestones (user_id, kind, title) values ('00000000-0000-0000-0000-000000000031', 'personal', 'First 5k');
insert into public.reminders (user_id, title, remind_at) values ('00000000-0000-0000-0000-000000000031', 'Stretch', '07:30');
do $$ begin
  if (select count(*) from public.health_entries) <> 1 then raise exception 'H1 sees other health entries'; end if;
  if (select count(*) from public.saved_milestones) <> 1 then raise exception 'H1 cannot read own milestones'; end if;
  if (select count(*) from public.reminders) <> 1 then raise exception 'H1 cannot read own reminders'; end if;
  begin
    insert into public.health_entries (user_id, entry_date, kind, sleep_minutes)
      values ('00000000-0000-0000-0000-000000000032', current_date, 'sleep', 1);
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.saved_milestones (user_id, goal_id, kind, title)
      values ('00000000-0000-0000-0000-000000000031', '50000000-0000-0000-0000-000000000032', 'goal', 'x');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.reminders (user_id, title, remind_at, goal_id)
      values ('00000000-0000-0000-0000-000000000031', 'x', '08:00', '50000000-0000-0000-0000-000000000032');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.health_entries (user_id, entry_date, kind)
      values ('00000000-0000-0000-0000-000000000031', current_date, 'sleep');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
end $$;
delete from public.health_entries;
reset role;
do $$ begin
  if (select count(*) from public.health_entries where user_id = '00000000-0000-0000-0000-000000000032') <> 1 then
    raise exception 'H1 deleted H2 health entry';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Account deletion: every user table, discovered from the schema
-- ---------------------------------------------------------------------------
-- Seeds one row in each table that references auth.users for a user who is
-- deleted (…0g) and for a bystander (…0h), deletes the first, and checks
-- that none of their rows remain while all of the bystander's rows do. The
-- table list comes from the foreign keys themselves and must match the
-- expected list, so a new user table fails here until it's covered.
reset role;
create function pg_temp.seed_user_data(uid uuid, tag text) returns void language plpgsql as $f$
declare
  g uuid := gen_random_uuid(); c uuid := gen_random_uuid(); cal uuid := gen_random_uuid(); fit uuid := gen_random_uuid();
  ob uuid := gen_random_uuid(); fc uuid := gen_random_uuid(); fa uuid := gen_random_uuid();
begin
  insert into public.recurring_commitments (user_id, title, start_time, end_time) values (uid, 'Work', '09:00', '17:00');
  insert into public.subscriptions (user_id, source, status, provider_subscription_id) values (uid, 'stripe', 'active', 'sub_' || tag);
  insert into public.usage_alerts (user_id, month, kind) values (uid, date '2027-02-01', 'ai_cost');
  insert into public.goals (id, user_id, title, goal_type, period) values (g, uid, 'Read', 'recurring', 'week');
  insert into public.daily_plans (user_id, plan_date) values (uid, current_date);
  insert into public.tasks (user_id, goal_id, title, task_date) values (uid, g, 't', current_date);
  insert into public.goal_progress (user_id, goal_id, logged_for) values (uid, g, current_date);
  insert into public.daily_check_ins (user_id, check_in_date, kind) values (uid, current_date, 'morning');
  insert into public.daily_insights (user_id, insight_date, content) values (uid, current_date, 'insight');
  insert into public.weekly_reviews (user_id, week_start, stats) values (uid, current_date, '{}');
  insert into public.conversations (id, user_id) values (c, uid);
  insert into public.conversation_messages (conversation_id, user_id, role, content) values (c, uid, 'user', 'hi');
  insert into public.user_memories (user_id, content) values (uid, 'note');
  insert into public.notifications (user_id, kind, body) values (uid, 'test', 'hi');
  insert into public.inbound_messages (user_id, provider, provider_message_id, from_number, body) values (uid, 'twilio', 'SM-' || tag, '+15550000001', 'text');
  insert into public.phone_verifications (user_id, phone, provider, expires_at) values (uid, '+15550000001', 'test', now());
  insert into public.ai_usage_events (user_id, feature, model, status) values (uid, 'chat', 'm', 'ok');
  insert into public.assistant_actions (user_id, conversation_id, tool, status) values (uid, c, 'create_task', 'succeeded');
  insert into public.integration_connections (id, user_id, provider, kind) values (cal, uid, 'google_calendar', 'calendar');
  insert into public.integration_credentials (connection_id, user_id, access_token_enc) values (cal, uid, 'v1.sealed');
  insert into public.calendar_events (user_id, connection_id, provider, provider_event_id, calendar_id, title, starts_at, ends_at)
    values (uid, cal, 'google_calendar', 'ev-' || tag, 'primary', 'Dentist', now(), now() + interval '1 hour');
  insert into public.integration_connections (id, user_id, provider, kind) values (fit, uid, 'apple_health', 'fitness');
  insert into public.fitness_daily_summaries (user_id, connection_id, provider, summary_date) values (uid, fit, 'apple_health', current_date);
  insert into public.fitness_workouts (user_id, connection_id, provider, provider_workout_id, activity_type, started_at, ended_at, duration_minutes)
    values (uid, fit, 'apple_health', 'wk-' || tag, 'running', now(), now() + interval '30 minutes', 30);
  insert into public.email_outbound (id, user_id, kind, to_email, subject, body, reply_token, dedupe_key)
    values (ob, uid, 'check_in', tag || '@example.com', 'Hi', 'Body', rpad('token' || tag, 40, '0'), 'k-' || tag);
  insert into public.email_inbound (user_id, provider, provider_email_id, outbound_id) values (uid, 'resend', 'em-' || tag, ob);
  insert into public.financial_connections (id, user_id, item_id) values (fc, uid, 'item-' || tag);
  insert into public.financial_credentials (connection_id, user_id, access_token_enc) values (fc, uid, 'v1.sealed');
  insert into public.financial_accounts (id, user_id, connection_id, provider_account_id, name, type) values (fa, uid, fc, 'acct-' || tag, 'Checking', 'depository');
  insert into public.financial_transactions (user_id, connection_id, account_id, provider_transaction_id, date, name, merchant_key, amount, category)
    values (uid, fc, fa, 'tx-' || tag, current_date, 'Coffee', 'coffee', -4.50, 'food');
  insert into public.recurring_payments (user_id, pattern_key, merchant_key, merchant_name, category, frequency, average_amount, last_amount, last_date, occurrences, confidence)
    values (uid, 'p-' || tag, 'gym', 'Gym', 'fitness', 'monthly', 40, 40, current_date, 3, 0.9);
  insert into public.financial_goals (user_id, name, target_amount) values (uid, 'Emergency fund', 1000);
  insert into public.financial_budgets (user_id, category, monthly_amount) values (uid, 'food', 400);
  insert into public.financial_income_profile (user_id) values (uid);
  insert into public.saved_milestones (user_id, goal_id, kind, title) values (uid, g, 'goal', 'Read · halfway');
  insert into public.health_entries (user_id, entry_date, kind, sleep_minutes) values (uid, current_date, 'sleep', 450);
  insert into public.reminders (user_id, title, remind_at, goal_id) values (uid, 'Stretch', '07:30', g);
  insert into public.period_reviews (user_id, period, period_start, went_well) values (uid, 'month', date_trunc('month', current_date)::date, 'ok');
  insert into public.push_devices (user_id, kind, token, platform) values (uid, 'expo', 'ExponentPushToken[' || tag || '-device-0001]', 'ios');
end
$f$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'deleted@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'bystander@example.com');
select pg_temp.seed_user_data('00000000-0000-0000-0000-0000000000a1', 'del');
select pg_temp.seed_user_data('00000000-0000-0000-0000-0000000000a2', 'keep');

-- The user tables, from the foreign keys to auth.users (table, column).
create temp table user_fk_tables as
  select c.conrelid::regclass::text as tbl, a.attname::text as col
  from pg_constraint c
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.connamespace = 'public'::regnamespace;

do $$
declare
  expected text[] := array[
    'ai_usage_events', 'assistant_actions', 'calendar_events', 'conversation_messages', 'conversations', 'daily_check_ins',
    'daily_insights', 'daily_plans', 'email_inbound', 'email_outbound', 'financial_accounts', 'financial_budgets', 'financial_connections',
    'financial_credentials', 'financial_goals', 'financial_income_profile', 'financial_transactions', 'fitness_daily_summaries', 'fitness_workouts', 'goal_progress',
    'goals', 'health_entries', 'inbound_messages', 'integration_connections', 'integration_credentials', 'notification_preferences', 'notifications',
    'period_reviews', 'phone_verifications', 'profiles', 'push_devices', 'recurring_commitments', 'recurring_payments', 'reminders', 'saved_milestones', 'subscriptions', 'tasks', 'usage_alerts', 'user_memories', 'weekly_reviews'];
  found text[];
  r record;
  n int;
begin
  select array_agg(distinct tbl order by tbl) into found from user_fk_tables;
  if found is distinct from expected then
    raise exception 'user tables changed (update this test and the deletion docs): found %', found;
  end if;
  if (select count(*) from user_fk_tables where (select confdeltype from pg_constraint k
        where k.conrelid = user_fk_tables.tbl::regclass and k.contype = 'f' and k.confrelid = 'auth.users'::regclass limit 1) <> 'c') > 0 then
    raise exception 'a user table does not cascade on account deletion';
  end if;
  -- Before deletion: both users have data in every table.
  for r in select * from user_fk_tables loop
    execute format('select count(*) from public.%I where %I = %L', r.tbl, r.col, '00000000-0000-0000-0000-0000000000a1') into n;
    if n = 0 then raise exception 'test setup: no row in % for the user to delete', r.tbl; end if;
  end loop;
end $$;

delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';

do $$
declare
  r record;
  n int;
begin
  for r in select * from user_fk_tables loop
    execute format('select count(*) from public.%I where %I = %L', r.tbl, r.col, '00000000-0000-0000-0000-0000000000a1') into n;
    if n <> 0 then raise exception 'account deletion left % row(s) in %', n, r.tbl; end if;
    execute format('select count(*) from public.%I where %I = %L', r.tbl, r.col, '00000000-0000-0000-0000-0000000000a2') into n;
    if n = 0 then raise exception 'account deletion removed the bystander''s rows in %', r.tbl; end if;
  end loop;
  -- Rows linked only indirectly (no user_id match) are gone too.
  if exists (select 1 from public.inbound_messages where provider_message_id = 'SM-del')
     or exists (select 1 from public.email_inbound where provider_email_id = 'em-del') then
    raise exception 'inbound message or email survived account deletion';
  end if;
end $$;
drop table user_fk_tables;

-- Early-access waitlist: server-only. Public roles can't read, write or call it.
do $$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'authenticated'] loop
    if has_table_privilege(role_name, 'public.waitlist_signups', 'SELECT')
       or has_table_privilege(role_name, 'public.waitlist_signups', 'INSERT')
       or has_table_privilege(role_name, 'public.waitlist_attempts', 'SELECT') then
      raise exception '% can access waitlist tables', role_name;
    end if;
    if has_function_privilege(role_name, 'public.waitlist_register(text, text, text, text, text, integer, interval, integer, interval)', 'EXECUTE')
       or has_function_privilege(role_name, 'public.waitlist_trend(text, text, integer)', 'EXECUTE') then
      raise exception '% can execute waitlist functions', role_name;
    end if;
  end loop;
end $$;

-- Register, de-duplicate (case-insensitive) and rate-limit per IP hash.
do $$
declare
  results text[] := array[]::text[];
begin
  results := results || public.waitlist_register(' Wait@Example.com ', 'Ann', 'consent', 'hero', 'iphash-test-000001');
  results := results || public.waitlist_register('wait@example.com', '', 'consent', 'nav', 'iphash-test-000001');
  results := results || public.waitlist_register('w2@example.com', null, 'consent', 'nav', 'iphash-test-000001');
  results := results || public.waitlist_register('w3@example.com', null, 'consent', 'nav', 'iphash-test-000001');
  results := results || public.waitlist_register('w4@example.com', null, 'consent', 'nav', 'iphash-test-000001');
  results := results || public.waitlist_register('w5@example.com', null, 'consent', 'nav', 'iphash-test-000001');
  results := results || public.waitlist_register('w5@example.com', null, 'consent', 'nav', 'iphash-test-000002');
  if results <> array['joined', 'duplicate', 'joined', 'joined', 'joined', 'rate_limited', 'joined'] then
    raise exception 'waitlist_register returned %', results;
  end if;
  if (select count(*) from public.waitlist_signups) <> 5 then raise exception 'waitlist rows wrong'; end if;
  if (select first_name from public.waitlist_signups where email = 'wait@example.com') <> 'Ann' then
    raise exception 'duplicate signup overwrote the original';
  end if;
  if (select sum(signups) from public.waitlist_trend('day', 'UTC', 30)) <> 5
     or (select count(*) from public.waitlist_trend('week', 'America/New_York', 12)) <> 12 then
    raise exception 'waitlist_trend wrong';
  end if;
end $$;
delete from public.waitlist_signups;
delete from public.waitlist_attempts;

-- push_devices: server-written, owner-readable only; push history fits public.notifications.
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'push-a@example.com'),
  ('00000000-0000-0000-0000-0000000000f2', 'push-b@example.com');
insert into public.push_devices (user_id, kind, token, platform, p256dh, auth_secret) values
  ('00000000-0000-0000-0000-0000000000f1', 'expo', 'ExponentPushToken[aaaaaaaaaaaaaaaa]', 'ios', null, null),
  ('00000000-0000-0000-0000-0000000000f2', 'web', 'https://push.example/endpoint-b', 'web', 'k', 'a');
do $$ begin
  begin
    insert into public.push_devices (user_id, kind, token, platform) values ('00000000-0000-0000-0000-0000000000f2', 'web', 'https://push.example/no-keys', 'web');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when check_violation then null;
  end;
end $$;
insert into public.notifications (user_id, channel, kind, body, dedupe_key) values ('00000000-0000-0000-0000-0000000000f1', 'push', 'reminder', 'Stretch', 'push:reminder:x:2026-12-29');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
do $$ begin
  if (select count(*) from public.push_devices) <> 1 then raise exception 'A sees push devices that are not theirs'; end if;
  begin
    insert into public.push_devices (user_id, kind, token, platform) values ('00000000-0000-0000-0000-0000000000f1', 'expo', 'ExponentPushToken[bbbbbbbbbbbbbbbb]', 'ios');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.push_devices;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from auth.users where id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2');

-- ---------------------------------------------------------------------------
-- Plans and billing
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'plan-a@example.com'),
  ('00000000-0000-0000-0000-0000000000c2', 'plan-b@example.com');

-- The server records a subscription for A.
insert into public.subscriptions (user_id, source, status, interval, current_period_end, provider_subscription_id)
values ('00000000-0000-0000-0000-0000000000c1', 'stripe', 'active', 'month', now() + interval '30 days', 'sub_test_a');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
do $$ begin
  if (select count(*) from public.subscriptions) <> 1 then raise exception 'A cannot read own subscription'; end if;
  -- Nobody grants themselves Pro.
  begin
    insert into public.subscriptions (user_id, source, status, provider_subscription_id)
    values ('00000000-0000-0000-0000-0000000000c1', 'manual', 'active', 'self-grant');
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.subscriptions set current_period_end = now() + interval '10 years';
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.billing_events;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.usage_alerts;
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ai_cost_since(now() - interval '30 days', null);
    raise exception 'EXPECTED_FAILURE_NOT_RAISED';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
do $$ begin
  if (select count(*) from public.subscriptions) <> 0 then raise exception 'B can see A subscription'; end if;
end $$;
reset role;

-- Server sums work.
do $$ begin
  insert into public.ai_usage_events (user_id, feature, model, status, estimated_cost_usd)
  values ('00000000-0000-0000-0000-0000000000c1', 'chat', 'x', 'ok', 0.25), ('00000000-0000-0000-0000-0000000000c2', 'chat', 'x', 'ok', 0.5);
  if public.ai_cost_since(now() - interval '1 hour', '00000000-0000-0000-0000-0000000000c1') <> 0.25 then raise exception 'ai_cost_since per user wrong'; end if;
  if public.ai_cost_since(now() - interval '1 hour', null) < 0.75 then raise exception 'ai_cost_since total wrong'; end if;
end $$;
delete from auth.users where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');

select 'RLS checks passed' as result;
