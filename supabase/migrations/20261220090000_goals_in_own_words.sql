-- Goals in a person's own words. What they said is kept as written (goal_text), and the
-- AI's structured version (goals) is a short list of goal cards they can edit:
-- [{ "kind": "weight", "title": "Lose 8 kg", "target": { "value": -8, "unit": "kg" }, "date": "2027-03-15" }, ...]
-- The calorie engine keeps using goal and goal_pace, which the app sets from these goals.
-- Additive only: existing profiles keep everything; the profiles RLS policies already cover new columns.

alter table public.profiles
  add column if not exists goal_text text,
  add column if not exists goals jsonb not null default '[]'::jsonb;

alter table public.profiles
  add constraint profiles_goals_shape check (
    jsonb_typeof(goals) = 'array' and jsonb_array_length(goals) <= 6
  ),
  add constraint profiles_goal_text_length check (goal_text is null or char_length(goal_text) <= 800);
