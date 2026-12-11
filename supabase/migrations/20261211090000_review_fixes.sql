-- Fixes from the 11 Dec 2026 engineering review.

-- 1. Safety floor enforced by the database too, not only the app:
--    no daily calorie target below 1,200 kcal.
alter table public.profiles drop constraint if exists profiles_target_kcal_check;
update public.profiles set target_kcal = 1200 where target_kcal < 1200;
alter table public.profiles add constraint profiles_target_kcal_check check (target_kcal between 1200 and 8000);

-- 2. Targets the person set by hand are kept; automatic recalculation skips them.
alter table public.profiles add column if not exists targets_manual boolean not null default false;

-- 3. Deleting an account also deletes its encrypted WHOOP tokens from the Vault
--    (the connection row itself goes by cascade, but Vault secrets would stay behind).
create or replace function private.forget_user_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets
  where id in (
    select c.access_secret_id from private.whoop_connections c where c.user_id = old.id
    union
    select c.refresh_secret_id from private.whoop_connections c where c.user_id = old.id
  );
  return old;
end;
$$;

revoke all on function private.forget_user_secrets() from public, anon, authenticated;

drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted before delete on auth.users
  for each row execute function private.forget_user_secrets();
