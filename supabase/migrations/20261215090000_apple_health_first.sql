-- Apple Health first (15 Dec 2026).
--   1. More about each person, so the coach can treat them as an individual:
--      goal details, training, food habits, daily life and coaching style.
--   2. Health days can now come from Apple Health as well as WHOOP. The phone reads
--      Apple Health and saves its own days; it can never change a WHOOP day.
--   3. Workouts from Apple Health (including apps that write there, like Strava).

-- 1. Profile -----------------------------------------------------------------
alter table public.profiles
  add column goal_pace text check (goal_pace in ('gentle', 'steady', 'aggressive')),
  add column target_weight_kg numeric(5, 1) check (target_weight_kg between 30 and 300),
  add column target_date date,
  add column training_types text[] not null default '{}',
  add column training_days int check (training_days between 0 and 7),
  add column experience text check (experience in ('new', 'some', 'experienced')),
  add column event_name text check (char_length(event_name) <= 80),
  add column event_date date,
  add column food_dislikes text check (char_length(food_dislikes) <= 300),
  add column cuisines text[] not null default '{}',
  add column meals_per_day int check (meals_per_day between 1 and 8),
  add column fasting text check (char_length(fasting) <= 200),
  add column alcohol text check (alcohol in ('never', 'rarely', 'weekly', 'often')),
  add column caffeine text check (caffeine in ('none', 'one', 'two_three', 'four_plus')),
  add column activity_level text check (activity_level in ('desk', 'mixed', 'on_feet', 'physical')),
  add column wake_time text check (wake_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  add column sleep_time text check (sleep_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  add column coach_style text check (coach_style in ('gentle', 'balanced', 'tough')),
  add column health_source text not null default 'apple' check (health_source in ('apple', 'whoop', 'none')),
  add column health_connected_at timestamptz;

-- 2. Health days from Apple Health ---------------------------------------------
-- recovery_pct holds Stoke's readiness estimate for Apple days (HRV, resting heart
-- rate and sleep against the person's own 30-day normal), and strain holds a load
-- estimate (0-21) from active calories, so every screen and the coach read one shape.
alter table public.daily_health
  add column source text not null default 'whoop' check (source in ('whoop', 'apple')),
  add column active_kcal int check (active_kcal between 0 and 10000),
  add column steps int check (steps between 0 and 200000),
  add column vo2max numeric(4, 1) check (vo2max between 10 and 100);

grant insert, update on public.daily_health to authenticated;

create policy "own apple health: add" on public.daily_health
  for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'apple');

create policy "own apple health: change" on public.daily_health
  for update to authenticated
  using (user_id = (select auth.uid()) and source = 'apple')
  with check (user_id = (select auth.uid()) and source = 'apple');

-- 3. Workouts from Apple Health ------------------------------------------------
create table public.health_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hk_uuid text not null,                 -- Apple Health's own id for the workout
  activity text not null,                -- e.g. running, traditionalStrengthTraining
  started_at timestamptz not null,
  ended_at timestamptz not null,
  kcal int check (kcal between 0 and 10000),
  distance_m int check (distance_m between 0 and 1000000),
  source_name text check (char_length(source_name) <= 80), -- the app that recorded it
  updated_at timestamptz not null default now(),
  unique (user_id, hk_uuid),
  check (ended_at >= started_at)
);

create index health_workouts_user_time on public.health_workouts (user_id, started_at desc);

create trigger health_workouts_updated_at before update on public.health_workouts
  for each row execute function public.set_updated_at();

alter table public.health_workouts enable row level security;

create policy "own health workouts: read" on public.health_workouts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own health workouts: add" on public.health_workouts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own health workouts: change" on public.health_workouts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own health workouts: remove" on public.health_workouts
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.health_workouts to authenticated;
grant all on public.health_workouts to service_role;
