-- Your own exercises. When someone logs a move that isn't in Stoke's catalogue (by voice
-- or typing), the AI proposes it with its muscles, the person confirms, and it is saved
-- here for them only. It then counts in their muscle load like any other exercise.
--
-- Catalogue rows have user_id null and are visible to everyone. Personal rows carry the
-- owner's id, start with "u_", and are visible only to that person.

alter table public.exercises
  add column if not exists user_id uuid references auth.users (id) on delete cascade,
  add column if not exists created_at timestamptz not null default now();

create index if not exists exercises_user on public.exercises (user_id) where user_id is not null;

-- Personal exercise ids are namespaced so they can never collide with the catalogue.
alter table public.exercises
  add constraint exercises_personal_id check (user_id is null or id like 'u\_%');

-- Personal exercises: at least one primary muscle, and a sensible number of each.
alter table public.exercises
  add constraint exercises_personal_muscle_counts check (
    user_id is null or (cardinality(primary_muscles) between 1 and 4 and cardinality(secondary_muscles) <= 8)
  );

drop policy if exists "exercise catalogue: read" on public.exercises;

create policy "exercise catalogue and own exercises: read" on public.exercises
  for select to anon, authenticated
  using (user_id is null or user_id = (select auth.uid()));

create policy "own exercises: add" on public.exercises
  for insert to authenticated
  with check (user_id = (select auth.uid()) and id like 'u\_%');

create policy "own exercises: edit" on public.exercises
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and id like 'u\_%');

create policy "own exercises: remove" on public.exercises
  for delete to authenticated
  using (user_id = (select auth.uid()));

grant insert, update, delete on public.exercises to authenticated;
