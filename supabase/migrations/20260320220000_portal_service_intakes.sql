-- Portal service catalog + walk / pet-sitting intake paths.
-- Walks: meet-and-greet + temperament. Sitting: date range + 2/3/4 visits per day.
-- Handler sitting checklist is deferred (see comment at bottom).

create table if not exists public.portal_walk_intakes (
  client_user_id uuid primary key references public.portal_clients (user_id) on delete cascade,
  meet_and_greet_requested boolean not null default true,
  meet_and_greet_notes text,
  is_aggressive boolean,
  is_calm boolean,
  loves_people boolean,
  medicine_relevant boolean not null default false,
  medicine_notes text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portal_sitting_intakes (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references public.portal_clients (user_id) on delete cascade,
  date_start date,
  date_end date,
  visits_per_day smallint check (visits_per_day in (2, 3, 4)),
  notes text,
  -- Scaffold only: full sitting intake fields land later.
  scaffold boolean not null default true,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portal_sitting_intakes_client_idx
  on public.portal_sitting_intakes (client_user_id, created_at desc);

-- One row per calendar day of a sit. Visit slots = visits_per_day.
create table if not exists public.portal_sitting_days (
  id uuid primary key default gen_random_uuid(),
  sitting_intake_id uuid not null references public.portal_sitting_intakes (id) on delete cascade,
  client_user_id uuid not null references public.portal_clients (user_id) on delete cascade,
  service_date date not null,
  visits_planned smallint not null check (visits_planned in (2, 3, 4)),
  visits_completed smallint not null default 0,
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'completed', 'skipped')),
  unique (sitting_intake_id, service_date)
);

create index if not exists portal_sitting_days_client_date_idx
  on public.portal_sitting_days (client_user_id, service_date);

alter table public.portal_walk_intakes enable row level security;
alter table public.portal_sitting_intakes enable row level security;
alter table public.portal_sitting_days enable row level security;

revoke all on public.portal_walk_intakes from anon;
revoke all on public.portal_sitting_intakes from anon;
revoke all on public.portal_sitting_days from anon;

grant select, insert, update on public.portal_walk_intakes to authenticated;
grant select, insert, update on public.portal_sitting_intakes to authenticated;
grant select on public.portal_sitting_days to authenticated;

drop policy if exists "walk intakes own" on public.portal_walk_intakes;
create policy "walk intakes own select"
  on public.portal_walk_intakes for select to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active());
create policy "walk intakes own write"
  on public.portal_walk_intakes for insert to authenticated
  with check (auth.uid() = client_user_id);
create policy "walk intakes own update"
  on public.portal_walk_intakes for update to authenticated
  using (auth.uid() = client_user_id)
  with check (auth.uid() = client_user_id);

drop policy if exists "sitting intakes own" on public.portal_sitting_intakes;
create policy "sitting intakes own select"
  on public.portal_sitting_intakes for select to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active());
create policy "sitting intakes own insert"
  on public.portal_sitting_intakes for insert to authenticated
  with check (auth.uid() = client_user_id);
create policy "sitting intakes own update"
  on public.portal_sitting_intakes for update to authenticated
  using (auth.uid() = client_user_id)
  with check (auth.uid() = client_user_id);

drop policy if exists "sitting days own" on public.portal_sitting_days;
create policy "sitting days own select"
  on public.portal_sitting_days for select to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active());

create or replace function public.upsert_portal_walk_intake(intake jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.portal_walk_intakes%rowtype;
  med_ok boolean := coalesce((intake->>'medicineRelevant')::boolean, false);
begin
  if uid is null then raise exception 'Sign-in required'; end if;
  if not exists (select 1 from public.portal_clients where user_id = uid) then
    raise exception 'Finish your profile first';
  end if;

  insert into public.portal_walk_intakes (
    client_user_id,
    meet_and_greet_requested,
    meet_and_greet_notes,
    is_aggressive,
    is_calm,
    loves_people,
    medicine_relevant,
    medicine_notes,
    completed_at,
    updated_at
  )
  values (
    uid,
    coalesce((intake->>'meetAndGreetRequested')::boolean, true),
    nullif(trim(coalesce(intake->>'meetAndGreetNotes', '')), ''),
    (intake->>'isAggressive')::boolean,
    (intake->>'isCalm')::boolean,
    (intake->>'lovesPeople')::boolean,
    med_ok,
    case when med_ok then nullif(trim(coalesce(intake->>'medicineNotes', '')), '') else null end,
    now(),
    now()
  )
  on conflict (client_user_id) do update
    set meet_and_greet_requested = excluded.meet_and_greet_requested,
        meet_and_greet_notes = excluded.meet_and_greet_notes,
        is_aggressive = excluded.is_aggressive,
        is_calm = excluded.is_calm,
        loves_people = excluded.loves_people,
        medicine_relevant = excluded.medicine_relevant,
        medicine_notes = excluded.medicine_notes,
        completed_at = now(),
        updated_at = now()
  returning * into row;

  return jsonb_build_object('ok', true, 'intake', to_jsonb(row));
end;
$$;

create or replace function public.upsert_portal_sitting_intake(intake jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.portal_sitting_intakes%rowtype;
  d0 date := nullif(intake->>'dateStart', '')::date;
  d1 date := nullif(intake->>'dateEnd', '')::date;
  freq int := nullif(intake->>'visitsPerDay', '')::int;
  day_cursor date;
begin
  if uid is null then raise exception 'Sign-in required'; end if;
  if not exists (select 1 from public.portal_clients where user_id = uid) then
    raise exception 'Finish your profile first';
  end if;
  if freq is not null and freq not in (2, 3, 4) then
    raise exception 'Choose 2, 3, or 4 visits per day';
  end if;
  if d0 is not null and d1 is not null and d1 < d0 then
    raise exception 'End date must be on or after the start date';
  end if;

  insert into public.portal_sitting_intakes (
    client_user_id, date_start, date_end, visits_per_day, notes, scaffold, updated_at
  )
  values (
    uid, d0, d1, freq,
    nullif(trim(coalesce(intake->>'notes', '')), ''),
    true,
    now()
  )
  returning * into row;

  -- Seed one tracking row per calendar day when the date range is known.
  if row.date_start is not null and row.date_end is not null and row.visits_per_day is not null then
    day_cursor := row.date_start;
    while day_cursor <= row.date_end loop
      insert into public.portal_sitting_days (
        sitting_intake_id, client_user_id, service_date, visits_planned
      )
      values (row.id, uid, day_cursor, row.visits_per_day)
      on conflict (sitting_intake_id, service_date) do update
        set visits_planned = excluded.visits_planned;
      day_cursor := day_cursor + 1;
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'intake', to_jsonb(row), 'scaffold', true);
end;
$$;

-- Extend home payload with service intakes (latest sitting + walk).
create or replace function public.get_portal_home()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  client public.portal_clients%rowtype;
  waiver_ver text;
  signed boolean := false;
  pets jsonb;
  bookings jsonb;
  walk_intake jsonb;
  sitting_intake jsonb;
  sitting_days jsonb;
begin
  if uid is null then
    raise exception 'Sign-in required';
  end if;

  select * into client from public.portal_clients where user_id = uid;

  select version into waiver_ver
  from public.portal_waiver_versions
  where active
  order by effective_at desc
  limit 1;

  if client.user_id is not null and waiver_ver is not null then
    select exists (
      select 1 from public.portal_waivers w
      where w.client_user_id = uid and w.version = waiver_ver
    ) into signed;
  end if;

  select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at), '[]'::jsonb)
  into pets
  from public.portal_pets p
  where p.client_user_id = uid;

  select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at desc), '[]'::jsonb)
  into bookings
  from public.portal_bookings b
  where b.client_user_id = uid;

  select to_jsonb(w) into walk_intake
  from public.portal_walk_intakes w
  where w.client_user_id = uid;

  select to_jsonb(s) into sitting_intake
  from public.portal_sitting_intakes s
  where s.client_user_id = uid
  order by s.created_at desc
  limit 1;

  select coalesce(jsonb_agg(to_jsonb(d) order by d.service_date), '[]'::jsonb)
  into sitting_days
  from public.portal_sitting_days d
  where d.client_user_id = uid
    and (sitting_intake is null or d.sitting_intake_id = (sitting_intake->>'id')::uuid);

  return jsonb_build_object(
    'ok', true,
    'signedIn', true,
    'userId', uid,
    'client', case when client.user_id is null then null else to_jsonb(client) end,
    'onboarded', client.onboarded_at is not null
      and coalesce(client.full_name, '') <> ''
      and coalesce(client.phone, '') <> '',
    'waiver', public.get_active_waiver_version(),
    'waiverSigned', signed,
    'canBook', signed
      and client.onboarded_at is not null
      and coalesce(client.full_name, '') <> '',
    'pets', coalesce(pets, '[]'::jsonb),
    'bookings', coalesce(bookings, '[]'::jsonb),
    'servicesSelectable', false,
    'walkIntake', walk_intake,
    'sittingIntake', sitting_intake,
    'sittingDays', coalesce(sitting_days, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.upsert_portal_walk_intake(jsonb) to authenticated;
grant execute on function public.upsert_portal_sitting_intake(jsonb) to authenticated;
grant execute on function public.get_portal_home() to authenticated;

-- DEFERRED: handler pet-sitting notes checklist table / RPC.
-- Do not create portal_sitting_visit_notes until Chase asks for it.
