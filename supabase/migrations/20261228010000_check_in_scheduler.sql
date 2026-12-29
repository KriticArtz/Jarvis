-- =============================================================================
-- Run the text and email check-in senders every 15 minutes
--
-- /api/cron/dispatch (texts) and /api/cron/email (scheduled email check-ins)
-- are meant to run every 15 minutes. Vercel Hobby only allows daily crons, so
-- this schedules them from the database with pg_cron + pg_net (free).
--
-- Both routes refuse any call without "Authorization: Bearer <CRON_SECRET>",
-- and both are safe to call repeatedly: every slot is sent at most once per
-- user per day, quiet hours and consent are checked on every send, and the
-- server switches (SMS_MODE, EMAIL_MODE, EMAIL_SCHEDULE_ENABLED) still decide
-- whether anything goes out.
--
-- The job reads two Vault secrets and does nothing until both exist:
--   check_in_base_url  e.g. https://www.arovenna.com   (no trailing slash)
--   cron_secret        the same value as CRON_SECRET in Vercel
-- Add them in Supabase → Project Settings → Vault, or:
--   select vault.create_secret('https://www.arovenna.com', 'check_in_base_url');
--   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
-- To stop it: select cron.unschedule('check-in-senders');
-- =============================================================================

create extension if not exists pg_net with schema extensions;

create or replace function public.run_check_in_senders()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  secret text;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name = 'check_in_base_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret';
  if base is null or secret is null or base !~ '^https://' then
    return;
  end if;
  perform net.http_get(
    url := base || '/api/cron/dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 60000
  );
  perform net.http_get(
    url := base || '/api/cron/email',
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 60000
  );
end;
$$;

-- Only the scheduler (postgres) may run it; never callable through the API.
revoke all on function public.run_check_in_senders() from public, anon, authenticated;

select cron.schedule('check-in-senders', '*/15 * * * *', $$select public.run_check_in_senders()$$);
