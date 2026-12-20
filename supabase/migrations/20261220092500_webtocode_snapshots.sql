-- Private, client-authored backups only. Never use these for billing or trusted scores.
-- Keep server-managed designs, results, and storage policies independent.
create table public.wtc_snapshots (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  design_id uuid not null,
  slot smallint not null check (slot between 1 and 16),
  revision uuid not null default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 240),
  payload text not null check (octet_length(payload) between 20 and 1398104),
  updated_at timestamptz not null default now(),
  primary key (user_id, design_id),
  unique (user_id, slot)
);
alter table public.wtc_snapshots enable row level security;
revoke all on public.wtc_snapshots from public, anon, authenticated;
grant select, delete on public.wtc_snapshots to authenticated;
grant insert (design_id, slot, title, payload) on public.wtc_snapshots to authenticated;
grant update (title, payload) on public.wtc_snapshots to authenticated;

create policy wtc_snapshot_owner on public.wtc_snapshots
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.wtc_stamp_snapshot()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := gen_random_uuid();
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function public.wtc_stamp_snapshot() from public, anon, authenticated;
create trigger wtc_stamp_snapshot before update on public.wtc_snapshots
  for each row execute function public.wtc_stamp_snapshot();

notify pgrst, 'reload schema';

