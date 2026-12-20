-- Phase 1 of the coach learning you (15 Dec 2026): habits worked out from logged meals.
--   meal_times   usual meal times, confirmed by the person (HH:MM each)
--   habits       what the app learned from the last 21 days of logs (meals a day,
--                times, usual meals, protein pattern); refreshed once a day; the coach reads it
alter table public.profiles
  add column meal_times text[] not null default '{}',
  add column habits jsonb,
  add column habits_updated_at timestamptz;
