-- Shared dispatch board: households, visits, change_log
-- v1: open anon read/write for Chase + Christina (private URL)

create table if not exists public.households (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.visits (
  id text primary key,
  week_number integer not null,
  day text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists visits_week_day_idx
  on public.visits (week_number, day);

create table if not exists public.change_log (
  id text primary key,
  at timestamptz not null,
  source text not null,
  summary text not null,
  visit_id text,
  payload jsonb not null default '{}'::jsonb
);

create index if not exists change_log_at_idx
  on public.change_log (at desc);

alter table public.households enable row level security;
alter table public.visits enable row level security;
alter table public.change_log enable row level security;

-- Shared board policies (anon = publishable key, no login yet)
drop policy if exists "anon all households" on public.households;
create policy "anon all households"
  on public.households for all to anon
  using (true) with check (true);

drop policy if exists "anon all visits" on public.visits;
create policy "anon all visits"
  on public.visits for all to anon
  using (true) with check (true);

drop policy if exists "anon all change_log" on public.change_log;
create policy "anon all change_log"
  on public.change_log for all to anon
  using (true) with check (true);

grant select, insert, update, delete on public.households to anon;
grant select, insert, update, delete on public.visits to anon;
grant select, insert, update, delete on public.change_log to anon;

-- Realtime so both phones update live
do $$
begin
  begin
    alter publication supabase_realtime add table public.households;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.visits;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.change_log;
  exception when duplicate_object then null;
  end;
end $$;
