-- The milestones / health / reminders migration granted its tables to
-- `authenticated` but left the platform's default grants for `anon` in place.
-- RLS already blocked anon (every policy is `to authenticated`); this makes the
-- grants match every other table: no anon access, and authenticated users get
-- only select / insert / update / delete.
revoke all on public.saved_milestones, public.health_entries, public.reminders, public.period_reviews from anon, authenticated;
grant select, insert, update, delete on public.saved_milestones, public.health_entries, public.reminders, public.period_reviews to authenticated;
