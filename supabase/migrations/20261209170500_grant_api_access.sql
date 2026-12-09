-- New Supabase projects don't open tables to the Data API automatically, so we
-- say exactly what each role may do. Row level security then narrows it further
-- to "only your own rows".
--   anon           = the app before anyone signs in
--   authenticated  = a signed-in user
--   service_role   = the back office's own server functions (never in the app)

grant select on public.exercises to anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.daily_health, public.whoop_workouts, public.ai_usage to authenticated;
grant select, insert on public.coach_messages to authenticated;
grant select, insert, update, delete on
  public.meals, public.food_items, public.favourites, public.gym_sessions, public.gym_sets
  to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
