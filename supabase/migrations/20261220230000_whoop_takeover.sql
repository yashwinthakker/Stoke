-- Connecting a WHOOP account that's linked to another Stoke account used to fail ("Connecting
-- WHOOP failed"): one WHOOP account may belong to one Stoke account, and the old link stayed.
-- Now the newest Stoke account to connect takes it over. Same signature and grants as before.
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
  -- One WHOOP account belongs to one Stoke account: the newest to connect takes it over
  -- (say, after a reinstall or moving from a guest account to Sign in with Apple). The old
  -- link and its stored keys are removed.
  if p_whoop_user_id is not null then
    delete from vault.secrets s
    using private.whoop_connections o
    where o.whoop_user_id = p_whoop_user_id and o.user_id <> p_user_id
      and s.id in (o.access_secret_id, o.refresh_secret_id);
    delete from private.whoop_connections o where o.whoop_user_id = p_whoop_user_id and o.user_id <> p_user_id;
  end if;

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
