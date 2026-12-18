-- ============================================================================
-- Our Little Vrindavan — our bucket list: dreams for the two of us.
-- Run AFTER 20261123001100_pictionary.sql. Safe to run more than once.
-- Adds only; existing data is not changed.
-- ============================================================================

create table if not exists public.bucket_items (
  id           uuid primary key default gen_random_uuid(),
  space_id     uuid not null references public.couple_spaces (id) on delete cascade,
  created_by   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 140),
  note         text check (char_length(note) <= 1000),
  emoji        text check (char_length(emoji) <= 16),
  category     text not null default 'someday'
               check (category in ('travel', 'food', 'adventure', 'cosy', 'learn', 'someday')),
  -- "we'd love to do this by…"
  target_date  date,
  -- "next up" — the ones we're most excited about
  starred      boolean not null default false,
  -- when it came true
  done_on      date,
  done_by      uuid references public.profiles (id) on delete set null,
  done_note    text check (char_length(done_note) <= 1000),
  memory_id    uuid references public.memories (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists bucket_items_space_idx on public.bucket_items (space_id, done_on, created_at desc);

drop trigger if exists bucket_items_touch on public.bucket_items;
create trigger bucket_items_touch before update on public.bucket_items
  for each row execute function public.touch_updated_at();

-- Keeps the "who ticked it" honest and the linked memory inside our own space.
create or replace function public.bucket_items_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.done_on is null then
    new.done_by := null;
  elsif tg_op = 'INSERT' or old.done_on is null then
    new.done_by := (select auth.uid());
  else
    new.done_by := old.done_by;
  end if;

  if new.memory_id is not null and not exists (
    select 1 from public.memories m where m.id = new.memory_id and m.space_id = new.space_id
  ) then
    raise exception 'That memory is not part of this space';
  end if;
  return new;
end;
$$;

revoke all on function public.bucket_items_guard() from public, anon, authenticated;

drop trigger if exists bucket_items_guard on public.bucket_items;
create trigger bucket_items_guard before insert or update on public.bucket_items
  for each row execute function public.bucket_items_guard();

-- ---------------------------------------------------------------------------
-- Row Level Security: both of us see, add, edit and tick off everything;
-- only the one who added a dream can remove it.
-- ---------------------------------------------------------------------------

alter table public.bucket_items enable row level security;

revoke all on table public.bucket_items from anon, authenticated;
grant select, insert, delete on table public.bucket_items to authenticated;
grant update (title, note, emoji, category, target_date, starred, done_on, done_note, memory_id)
  on table public.bucket_items to authenticated;

drop policy if exists "bucket: members read" on public.bucket_items;
create policy "bucket: members read" on public.bucket_items
  for select to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "bucket: members add" on public.bucket_items;
create policy "bucket: members add" on public.bucket_items
  for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = (select auth.uid()));

drop policy if exists "bucket: members edit" on public.bucket_items;
create policy "bucket: members edit" on public.bucket_items
  for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

drop policy if exists "bucket: creator removes" on public.bucket_items;
create policy "bucket: creator removes" on public.bucket_items
  for delete to authenticated
  using (public.is_space_member(space_id) and created_by = (select auth.uid()));
