-- Two morning briefs, the session in the chat, and push notifications.

-- 1. Yesterday's summary is its own kind of coach message.
alter table public.coach_messages drop constraint if exists coach_messages_kind_check;
alter table public.coach_messages add constraint coach_messages_kind_check
  check (kind in ('chat', 'morning_plan', 'day_review', 'day_summary', 'weekly_report', 'workout_suggestion'));

-- 2. Ticking sets in the chat: people may change the meta (ticks) of their own messages, and
--    nothing else about them.
grant update (meta) on public.coach_messages to authenticated;
drop policy if exists "own coach messages: tick" on public.coach_messages;
create policy "own coach messages: tick" on public.coach_messages
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 3. Push: one row per phone, and a switch for the morning notification.
create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
drop policy if exists "own push tokens" on public.push_tokens;
create policy "own push tokens" on public.push_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.push_tokens to authenticated;
grant select, insert, update, delete on public.push_tokens to service_role;

alter table public.profiles add column if not exists brief_push boolean not null default true;

-- 4. One yesterday summary and one morning plan per person per day, however many callers race
--    (the schedule, WHOOP's webhook, Today and Coach opening). Older duplicates go first.
delete from public.coach_messages m
using public.coach_messages newer
where m.kind in ('morning_plan', 'day_summary')
  and newer.user_id = m.user_id and newer.kind = m.kind and newer.day = m.day
  and newer.created_at > m.created_at;
create unique index if not exists coach_messages_one_brief_a_day
  on public.coach_messages (user_id, kind, day)
  where kind in ('morning_plan', 'day_summary');

-- 5. Ticks are saved one at a time, so two quick taps can't overwrite each other.
create or replace function public.set_tick(p_message uuid, p_key text, p_on boolean, p_set jsonb default null)
returns void
language sql
security invoker
set search_path = public
as $$
  update public.coach_messages
  set meta = jsonb_set(
    jsonb_set(
      coalesce(meta, '{}'::jsonb),
      '{ticks}',
      case when p_on then coalesce(meta -> 'ticks', '{}'::jsonb) || jsonb_build_object(p_key, true)
           else coalesce(meta -> 'ticks', '{}'::jsonb) - p_key end
    ),
    '{sets}',
    case when p_set is null then coalesce(meta -> 'sets', '{}'::jsonb)
         else coalesce(meta -> 'sets', '{}'::jsonb) || jsonb_build_object(p_key, p_set) end
  )
  where id = p_message and user_id = auth.uid() and kind = 'workout_suggestion';
$$;
grant execute on function public.set_tick(uuid, text, boolean, jsonb) to authenticated;

-- 6. Who has used the app lately: the morning schedule skips anyone away for 3 days or more.
alter table public.profiles add column if not exists last_seen_at timestamptz;

-- 7. Everyone the schedule might write for right now, in one query: their local hour, whether
--    today's plan exists and whether today's recovery is in. Back office only.
create or replace function public.morning_candidates()
returns table (id uuid, timezone text, health_source text, local_hour int, local_day date, written boolean, recovery_today boolean)
language sql
security definer
set search_path = public
as $$
  select p.id,
         p.timezone,
         p.health_source,
         extract(hour from (now() at time zone coalesce(nullif(p.timezone, ''), 'UTC')))::int,
         (now() at time zone coalesce(nullif(p.timezone, ''), 'UTC'))::date,
         exists (select 1 from public.coach_messages m
                 where m.user_id = p.id and m.kind = 'morning_plan'
                   and m.day = (now() at time zone coalesce(nullif(p.timezone, ''), 'UTC'))::date),
         exists (select 1 from public.daily_health h
                 where h.user_id = p.id and h.recovery_pct is not null
                   and h.day = (now() at time zone coalesce(nullif(p.timezone, ''), 'UTC'))::date)
  from public.profiles p
  where p.onboarded_at is not null
    and p.last_seen_at > now() - interval '3 days';
$$;
revoke all on function public.morning_candidates() from public, anon, authenticated;
grant execute on function public.morning_candidates() to service_role;
