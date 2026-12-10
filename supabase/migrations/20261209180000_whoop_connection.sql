-- Phase 3: WHOOP connection plumbing.
--
-- WHOOP sign-in tokens are stored encrypted in Supabase Vault. The
-- whoop_connections row only keeps the Vault ids. Every helper below can be
-- called only by the back office (service_role), never by the phone app.

alter table private.whoop_connections
  drop column access_token,
  drop column refresh_token,
  add column access_secret_id uuid,
  add column refresh_secret_id uuid,
  add column last_error text;

create unique index whoop_connections_whoop_user on private.whoop_connections (whoop_user_id);

-- Short-lived "state" codes that tie a WHOOP sign-in back to the user who started it.
create table private.whoop_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  return_url text not null,
  created_at timestamptz not null default now()
);

alter table private.whoop_oauth_states enable row level security;

-- ---------------------------------------------------------------------------
-- Helpers for the back office
-- ---------------------------------------------------------------------------

create or replace function public.whoop_create_state(p_state text, p_user_id uuid, p_return_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.whoop_oauth_states where created_at < now() - interval '1 hour';
  insert into private.whoop_oauth_states (state, user_id, return_url) values (p_state, p_user_id, p_return_url);
end;
$$;

-- Returns the user and return address for a state, once, if it is under 10 minutes old.
create or replace function public.whoop_take_state(p_state text)
returns table (user_id uuid, return_url text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
    delete from private.whoop_oauth_states s
    where s.state = p_state and s.created_at > now() - interval '10 minutes'
    returning s.user_id, s.return_url;
end;
$$;

create or replace function public.whoop_save_connection(
  p_user_id uuid,
  p_whoop_user_id text,
  p_access_token text,
  p_refresh_token text,
  p_expires_at timestamptz,
  p_scopes text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing private.whoop_connections%rowtype;
  access_id uuid;
  refresh_id uuid;
begin
  select * into existing from private.whoop_connections where user_id = p_user_id for update;

  if existing.access_secret_id is not null then
    perform vault.update_secret(existing.access_secret_id, p_access_token);
    access_id := existing.access_secret_id;
  else
    access_id := vault.create_secret(p_access_token, 'whoop_access_' || p_user_id, 'WHOOP access token');
  end if;

  if existing.refresh_secret_id is not null then
    perform vault.update_secret(existing.refresh_secret_id, coalesce(p_refresh_token, ''));
    refresh_id := existing.refresh_secret_id;
  else
    refresh_id := vault.create_secret(coalesce(p_refresh_token, ''), 'whoop_refresh_' || p_user_id, 'WHOOP refresh token');
  end if;

  insert into private.whoop_connections as c
    (user_id, whoop_user_id, access_secret_id, refresh_secret_id, expires_at, scopes, last_error)
  values
    (p_user_id, p_whoop_user_id, access_id, refresh_id, p_expires_at, p_scopes, null)
  on conflict (user_id) do update set
    whoop_user_id = coalesce(excluded.whoop_user_id, c.whoop_user_id),
    access_secret_id = excluded.access_secret_id,
    refresh_secret_id = excluded.refresh_secret_id,
    expires_at = excluded.expires_at,
    scopes = coalesce(excluded.scopes, c.scopes),
    last_error = null;
end;
$$;

create or replace function public.whoop_get_connection(p_user_id uuid)
returns table (
  whoop_user_id text,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  last_synced_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.whoop_user_id,
         (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.access_secret_id),
         (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.refresh_secret_id),
         c.expires_at,
         c.last_synced_at
  from private.whoop_connections c
  where c.user_id = p_user_id;
$$;

create or replace function public.whoop_user_for(p_whoop_user_id text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.user_id from private.whoop_connections c where c.whoop_user_id = p_whoop_user_id;
$$;

create or replace function public.whoop_connected_users()
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select c.user_id from private.whoop_connections c;
$$;

create or replace function public.whoop_mark_synced(p_user_id uuid, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.whoop_connections
  set last_synced_at = case when p_error is null then now() else last_synced_at end,
      last_error = p_error
  where user_id = p_user_id;
$$;

create or replace function public.whoop_delete_connection(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c private.whoop_connections%rowtype;
begin
  select * into c from private.whoop_connections where user_id = p_user_id;
  if not found then
    return;
  end if;
  delete from vault.secrets where id in (c.access_secret_id, c.refresh_secret_id);
  delete from private.whoop_connections where user_id = p_user_id;
end;
$$;

-- Only the back office may call these.
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.whoop_create_state(text, uuid, text)',
    'public.whoop_take_state(text)',
    'public.whoop_save_connection(uuid, text, text, text, timestamptz, text[])',
    'public.whoop_get_connection(uuid)',
    'public.whoop_user_for(text)',
    'public.whoop_connected_users()',
    'public.whoop_mark_synced(uuid, text)',
    'public.whoop_delete_connection(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end;
$$;

-- The phone's "am I connected?" check now also reports a sync problem, if any.
drop function public.whoop_status();

create function public.whoop_status()
returns table (connected boolean, last_synced_at timestamptz, last_error text)
language sql
stable
security definer
set search_path = ''
as $$
  select true, c.last_synced_at, c.last_error
  from private.whoop_connections c
  where c.user_id = auth.uid()
  union all
  select false, null, null
  where not exists (select 1 from private.whoop_connections c where c.user_id = auth.uid())
  limit 1;
$$;

revoke execute on function public.whoop_status() from public, anon;
grant execute on function public.whoop_status() to authenticated;

-- The sync writes WHOOP numbers into these tables and needs a unique key per day/workout.
-- (Already there: daily_health primary key (user_id, day); whoop_workouts unique (user_id, whoop_id).)
