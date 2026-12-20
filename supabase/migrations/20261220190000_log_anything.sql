-- Logging anything in one message (Coach chat and Siri).
--
-- log_id: one per message, so a retry finishes the same log instead of saving it twice, and
-- Undo removes exactly what that message saved. source on gym_sessions says where a workout
-- came from (app, chat, siri) for analytics. coach_messages.meta links a confirmation to
-- what it saved, so the chat can show it as a card with Undo.
alter table public.meals add column if not exists log_id text check (char_length(log_id) <= 64);
alter table public.gym_sessions add column if not exists log_id text check (char_length(log_id) <= 64);
alter table public.gym_sessions
  add column if not exists source text not null default 'app' check (source in ('app', 'chat', 'siri', 'voice'));
alter table public.coach_messages add column if not exists meta jsonb;

create index if not exists meals_log_id on public.meals (user_id, log_id) where log_id is not null;
create index if not exists gym_sessions_log_id on public.gym_sessions (user_id, log_id) where log_id is not null;

-- Siri runs without the app open, so it can't use the person's sign-in. Each phone gets its
-- own random key; only a hash is stored, and the back office looks the person up by it.
create table if not exists public.siri_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.siri_keys enable row level security;
-- No policies and no grants: only the back office (service role) reads or writes keys.
