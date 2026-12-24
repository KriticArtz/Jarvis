-- =============================================================================
-- Customizable Home and menu
--
-- What each person chose to see: Home sections they hid and menu tabs they
-- moved out of the bar. Part of the same per-user personalization on
-- profiles. An empty object means "the default layout", so existing users see
-- no change until they customize.
--   { "hidden": ["finances", ...], "tabs_hidden": ["health", ...] }
-- =============================================================================

alter table public.profiles
  add column home_layout jsonb not null default '{}'::jsonb
    check (jsonb_typeof(home_layout) = 'object' and pg_column_size(home_layout) < 2048);

-- Column-level update grant, like the other personalization columns.
grant update (home_layout) on public.profiles to authenticated;
