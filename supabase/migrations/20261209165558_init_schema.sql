-- Fuel: first version of the back-office database.
--
-- Plain-English map:
--   profiles          one row per user: goal, diet, body numbers, daily targets
--   daily_health      one row per user per day: WHOOP recovery, strain, sleep, calories burned
--   whoop_workouts    workouts WHOOP detected (runs, HYROX, gym...)
--   meals             one row per meal logged (photo, voice, text, Siri, favourite)
--   food_items        the foods inside a meal, each with its own macros
--   favourites        saved meals you can re-log in one tap
--   exercises         shared catalogue of gym exercises and the muscles they work
--   gym_sessions      one row per gym workout you log
--   gym_sets          each set: exercise, reps, weight
--   coach_messages    chat with the coach, morning plans, day reviews, weekly reports
--   ai_usage          every AI call and what it cost (so we know the cost per user)
--   private.whoop_connections  WHOOP sign-in tokens; never visible to the phone
--
-- Privacy: row level security (RLS) is on for every table, so a signed-in user
-- can only read and change their own rows. The back office's own functions use a
-- separate server key that bypasses RLS; that key never goes in the phone app.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  goal text check (goal in ('lose_fat', 'maintain', 'build_muscle', 'performance')),
  diet_type text,                       -- e.g. omnivore, vegetarian, vegan, eggetarian
  allergies text[] not null default '{}',
  sex text check (sex in ('female', 'male', 'other')),
  birth_year int check (birth_year between 1900 and 2100),
  height_cm numeric(5, 1) check (height_cm between 50 and 260),
  weight_kg numeric(5, 1) check (weight_kg between 20 and 400),
  timezone text not null default 'UTC', -- IANA name, e.g. Europe/Madrid
  target_kcal int check (target_kcal between 800 and 8000),
  target_protein_g int check (target_protein_g between 0 and 600),
  target_carbs_g int check (target_carbs_g between 0 and 1200),
  target_fat_g int check (target_fat_g between 0 and 400),
  hide_numbers boolean not null default false, -- guardrail: hide calorie numbers
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Every new sign-up gets an empty profile automatically.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- WHOOP data
-- ---------------------------------------------------------------------------

create table public.daily_health (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,                    -- the user's local date
  recovery_pct int check (recovery_pct between 0 and 100),
  hrv_ms numeric(6, 1),
  resting_hr int,
  strain numeric(4, 1) check (strain between 0 and 21),
  kcal_burned int,
  sleep_minutes int,
  sleep_performance_pct int check (sleep_performance_pct between 0 and 100),
  is_partial_day boolean not null default true, -- today's burn is still growing
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create trigger daily_health_updated_at before update on public.daily_health
  for each row execute function public.set_updated_at();

create table public.whoop_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  whoop_id text not null,
  sport text,
  started_at timestamptz not null,
  ended_at timestamptz,
  strain numeric(4, 1),
  kcal int,
  avg_hr int,
  max_hr int,
  zone_minutes jsonb,                   -- minutes in each heart-rate zone
  updated_at timestamptz not null default now(),
  unique (user_id, whoop_id)
);

create index whoop_workouts_user_time on public.whoop_workouts (user_id, started_at desc);

create trigger whoop_workouts_updated_at before update on public.whoop_workouts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Food
-- ---------------------------------------------------------------------------

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  eaten_at timestamptz not null default now(),
  day date not null,                    -- the user's local date
  title text,                           -- e.g. "Dal, 2 rotis, salad"
  source text not null check (source in ('photo', 'voice', 'text', 'siri', 'favourite', 'manual')),
  status text not null default 'estimating' check (status in ('estimating', 'ready', 'failed')),
  photo_path text,                      -- path in the private meal-photos storage bucket
  raw_input text,                       -- what the user said or typed
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index meals_user_day on public.meals (user_id, day);

create trigger meals_updated_at before update on public.meals
  for each row execute function public.set_updated_at();

create table public.food_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  portion text,                         -- e.g. "2 rotis", "1 bowl"
  grams numeric(7, 1),
  kcal int not null default 0 check (kcal >= 0),
  protein_g numeric(6, 1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6, 1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6, 1) not null default 0 check (fat_g >= 0),
  fibre_g numeric(6, 1) check (fibre_g >= 0),
  confidence text check (confidence in ('high', 'medium', 'low')),
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index food_items_meal on public.food_items (meal_id);
create index food_items_user on public.food_items (user_id);

create table public.favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  items jsonb not null default '[]',    -- copy of the food items to re-log
  use_count int not null default 0,
  created_at timestamptz not null default now()
);

create index favourites_user on public.favourites (user_id);

-- ---------------------------------------------------------------------------
-- Training
-- ---------------------------------------------------------------------------

-- Shared catalogue (not personal), readable by everyone, edited only by the back office.
create table public.exercises (
  id text primary key,                  -- e.g. 'bench_press'
  name text not null,
  primary_muscles text[] not null,      -- count fully in the muscle load index
  secondary_muscles text[] not null default '{}', -- count at half
  equipment text,
  is_bodyweight boolean not null default false
);

create table public.gym_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  day date not null,
  name text,                            -- e.g. "Upper pull"
  notes text,
  whoop_workout_id uuid references public.whoop_workouts (id) on delete set null,
  created_at timestamptz not null default now()
);

create index gym_sessions_user_day on public.gym_sessions (user_id, day desc);

create table public.gym_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.gym_sessions (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  set_number int not null check (set_number > 0),
  reps int check (reps between 0 and 1000),
  weight_kg numeric(6, 2) check (weight_kg >= 0),
  rpe numeric(3, 1) check (rpe between 1 and 10), -- how hard it felt, optional
  created_at timestamptz not null default now()
);

create index gym_sets_session on public.gym_sets (session_id);
create index gym_sets_user_exercise on public.gym_sets (user_id, exercise_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Coach and costs
-- ---------------------------------------------------------------------------

create table public.coach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'chat' check (kind in ('chat', 'morning_plan', 'day_review', 'weekly_report', 'workout_suggestion')),
  role text not null check (role in ('user', 'coach')),
  content text not null,
  day date,
  created_at timestamptz not null default now()
);

create index coach_messages_user_time on public.coach_messages (user_id, created_at desc);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  feature text not null,                -- e.g. 'meal_estimate', 'chat', 'morning_plan'
  model text not null,
  input_tokens int not null default 0,
  cached_input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  created_at timestamptz not null default now()
);

create index ai_usage_user_time on public.ai_usage (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- WHOOP tokens: kept in a private schema the Data API never exposes.
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.whoop_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  whoop_user_id text,
  access_token text,                    -- to be encrypted with Supabase Vault in phase 3
  refresh_token text,
  expires_at timestamptz,
  scopes text[],
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table private.whoop_connections enable row level security;

-- Only the back office's server role may touch the tokens.
grant usage on schema private to service_role;
grant select, insert, update, delete on private.whoop_connections to service_role;

create trigger whoop_connections_updated_at before update on private.whoop_connections
  for each row execute function public.set_updated_at();

-- Lets the phone ask "am I connected?" without ever seeing the tokens.
create or replace function public.whoop_status()
returns table (connected boolean, last_synced_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.whoop_connections c where c.user_id = auth.uid()),
         (select c.last_synced_at from private.whoop_connections c where c.user_id = auth.uid());
$$;

revoke execute on function public.whoop_status() from public, anon;
grant execute on function public.whoop_status() to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security: each user sees only their own rows
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.daily_health enable row level security;
alter table public.whoop_workouts enable row level security;
alter table public.meals enable row level security;
alter table public.food_items enable row level security;
alter table public.favourites enable row level security;
alter table public.exercises enable row level security;
alter table public.gym_sessions enable row level security;
alter table public.gym_sets enable row level security;
alter table public.coach_messages enable row level security;
alter table public.ai_usage enable row level security;

-- Profiles: read and edit your own (rows are created by the sign-up trigger).
create policy "own profile: read" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "own profile: update" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- WHOOP data is written only by the back office's sync; users can read theirs.
create policy "own health: read" on public.daily_health
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "own whoop workouts: read" on public.whoop_workouts
  for select to authenticated using ((select auth.uid()) = user_id);

-- Things the user logs: full control over their own rows.
create policy "own meals" on public.meals
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own food items" on public.food_items
  for all to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.meals m where m.id = meal_id and m.user_id = (select auth.uid()))
  );
create policy "own favourites" on public.favourites
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own gym sessions" on public.gym_sessions
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own gym sets" on public.gym_sets
  for all to authenticated using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.gym_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );

-- Coach: users read their history and can add their own chat messages;
-- coach replies, plans and reviews are written by the back office.
create policy "own coach messages: read" on public.coach_messages
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "own coach messages: send" on public.coach_messages
  for insert to authenticated with check ((select auth.uid()) = user_id and role = 'user' and kind = 'chat');

-- AI costs: users can see their own usage; only the back office writes it.
create policy "own ai usage: read" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- Exercise catalogue: anyone may read it.
create policy "exercise catalogue: read" on public.exercises
  for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- Meal photos: private storage bucket, one folder per user (<user id>/<file>)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meal-photos', 'meal-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;

create policy "own meal photos: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own meal photos: upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own meal photos: delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Starter exercise catalogue (muscles drive the muscle load map)
-- ---------------------------------------------------------------------------

insert into public.exercises (id, name, primary_muscles, secondary_muscles, equipment, is_bodyweight) values
  ('bench_press',          'Bench press',            '{chest}',            '{triceps,front_delts}',        'barbell',    false),
  ('incline_db_press',     'Incline dumbbell press', '{chest,front_delts}','{triceps}',                    'dumbbell',   false),
  ('push_up',              'Push-up',                '{chest}',            '{triceps,front_delts,core}',   'bodyweight', true),
  ('overhead_press',       'Overhead press',         '{front_delts}',      '{triceps,side_delts,core}',    'barbell',    false),
  ('lateral_raise',        'Lateral raise',          '{side_delts}',       '{}',                           'dumbbell',   false),
  ('dip',                  'Dip',                    '{chest,triceps}',    '{front_delts}',                'bodyweight', true),
  ('triceps_pushdown',     'Triceps pushdown',       '{triceps}',          '{}',                           'cable',      false),
  ('pull_up',              'Pull-up',                '{lats}',             '{biceps,upper_back,rear_delts}','bodyweight', true),
  ('lat_pulldown',         'Lat pulldown',           '{lats}',             '{biceps,upper_back}',          'cable',      false),
  ('barbell_row',          'Barbell row',            '{upper_back,lats}',  '{biceps,rear_delts,lower_back}','barbell',   false),
  ('seated_cable_row',     'Seated cable row',       '{upper_back,lats}',  '{biceps,rear_delts}',          'cable',      false),
  ('face_pull',            'Face pull',              '{rear_delts}',       '{upper_back}',                 'cable',      false),
  ('biceps_curl',          'Biceps curl',            '{biceps}',           '{forearms}',                   'dumbbell',   false),
  ('back_squat',           'Back squat',             '{quads,glutes}',     '{hamstrings,lower_back,core}', 'barbell',    false),
  ('front_squat',          'Front squat',            '{quads}',            '{glutes,core,upper_back}',     'barbell',    false),
  ('leg_press',            'Leg press',              '{quads,glutes}',     '{hamstrings}',                 'machine',    false),
  ('lunge',                'Walking lunge',          '{quads,glutes}',     '{hamstrings,core}',            'dumbbell',   false),
  ('deadlift',             'Deadlift',               '{hamstrings,glutes,lower_back}','{upper_back,forearms,quads}','barbell',false),
  ('romanian_deadlift',    'Romanian deadlift',      '{hamstrings,glutes}','{lower_back}',                 'barbell',    false),
  ('hip_thrust',           'Hip thrust',             '{glutes}',           '{hamstrings}',                 'barbell',    false),
  ('leg_curl',             'Leg curl',               '{hamstrings}',       '{calves}',                     'machine',    false),
  ('leg_extension',        'Leg extension',          '{quads}',            '{}',                           'machine',    false),
  ('calf_raise',           'Calf raise',             '{calves}',           '{}',                           'machine',    false),
  ('plank',                'Plank',                  '{core}',             '{front_delts}',                'bodyweight', true),
  ('hanging_leg_raise',    'Hanging leg raise',      '{core}',             '{forearms}',                   'bodyweight', true),
  ('sled_push',            'Sled push',              '{quads,glutes}',     '{calves,chest,triceps,core}',  'sled',       false),
  ('sled_pull',            'Sled pull',              '{hamstrings,upper_back}','{biceps,glutes,forearms}', 'sled',       false),
  ('wall_ball',            'Wall ball',              '{quads,front_delts}','{glutes,triceps,core}',        'medicine_ball', false),
  ('burpee_broad_jump',    'Burpee broad jump',      '{quads,glutes,chest}','{triceps,core,calves}',       'bodyweight', true),
  ('farmers_carry',        'Farmers carry',          '{forearms,upper_back}','{core,glutes}',              'kettlebell', false),
  ('sandbag_lunge',        'Sandbag lunge',          '{quads,glutes}',     '{core,upper_back}',            'sandbag',    false),
  ('rowing_erg',           'Rowing (erg)',           '{lats,quads}',       '{upper_back,biceps,hamstrings,core}','rower', false),
  ('ski_erg',              'SkiErg',                 '{lats,triceps}',     '{core,front_delts}',           'skierg',     false)
on conflict (id) do nothing;
