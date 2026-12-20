-- Small bits of app state that should follow the person to a new phone (which coach
-- question was asked today, when a coach notice was last seen). Stored on the profile so
-- nothing lives only on the device.
alter table public.profiles
  add column if not exists ui_state jsonb not null default '{}'::jsonb;

alter table public.profiles
  drop constraint if exists profiles_ui_state_small;
alter table public.profiles
  add constraint profiles_ui_state_small check (
    jsonb_typeof(ui_state) = 'object' and pg_column_size(ui_state) < 4096
  );
