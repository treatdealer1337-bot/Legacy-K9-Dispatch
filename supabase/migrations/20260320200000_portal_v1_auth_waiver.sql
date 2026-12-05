-- Client portal v1: authenticated clients, profiles, pets, versioned waivers
-- Email/password + magic-link via Supabase Auth (enable Email provider in dashboard)

create table if not exists public.portal_clients (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  address_line1 text,
  address_line2 text,
  city text,
  state text,
  postal_code text,
  emergency_name text,
  emergency_phone text,
  vet_name text,
  vet_phone text,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portal_pets (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references public.portal_clients (user_id) on delete cascade,
  name text not null,
  species text not null default 'dog',
  breed text,
  age_years numeric,
  medical_notes text,
  behavioral_notes text,
  feeding_schedule text,
  vet_name text,
  vet_phone text,
  photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portal_pets_client_idx
  on public.portal_pets (client_user_id);

create table if not exists public.portal_waiver_versions (
  version text primary key,
  title text not null,
  body text not null,
  effective_at timestamptz not null default now(),
  active boolean not null default true
);

create table if not exists public.portal_waivers (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references public.portal_clients (user_id) on delete cascade,
  version text not null references public.portal_waiver_versions (version),
  signed_at timestamptz not null default now(),
  ip text,
  user_agent text,
  signature_name text not null,
  signature_blob text,
  unique (client_user_id, version)
);

create index if not exists portal_waivers_client_idx
  on public.portal_waivers (client_user_id, signed_at desc);

create table if not exists public.portal_bookings (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references public.portal_clients (user_id) on delete cascade,
  pet_ids uuid[] not null default '{}',
  service_type text not null,
  date_start date,
  date_end date,
  notes text,
  status text not null default 'requested'
    check (status in ('requested', 'confirmed', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portal_bookings_client_idx
  on public.portal_bookings (client_user_id, created_at desc);

alter table public.portal_clients enable row level security;
alter table public.portal_pets enable row level security;
alter table public.portal_waivers enable row level security;
alter table public.portal_waiver_versions enable row level security;
alter table public.portal_bookings enable row level security;

revoke all on public.portal_clients from anon;
revoke all on public.portal_pets from anon;
revoke all on public.portal_waivers from anon;
revoke all on public.portal_waiver_versions from anon;
revoke all on public.portal_bookings from anon;

grant select, insert, update, delete on public.portal_clients to authenticated;
grant select, insert, update, delete on public.portal_pets to authenticated;
grant select, insert on public.portal_waivers to authenticated;
grant select on public.portal_waiver_versions to authenticated;
grant select, insert, update on public.portal_bookings to authenticated;

-- Own-row RLS (hard isolation — not UI-only)
drop policy if exists "portal clients own" on public.portal_clients;
create policy "portal clients own select"
  on public.portal_clients for select to authenticated
  using (auth.uid() = user_id or public.staff_access_active());
create policy "portal clients own insert"
  on public.portal_clients for insert to authenticated
  with check (auth.uid() = user_id);
create policy "portal clients own update"
  on public.portal_clients for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "portal pets own" on public.portal_pets;
create policy "portal pets own select"
  on public.portal_pets for select to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active());
create policy "portal pets own write"
  on public.portal_pets for all to authenticated
  using (auth.uid() = client_user_id)
  with check (auth.uid() = client_user_id);

drop policy if exists "portal waivers own" on public.portal_waivers;
create policy "portal waivers own select"
  on public.portal_waivers for select to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active());
create policy "portal waivers own insert"
  on public.portal_waivers for insert to authenticated
  with check (auth.uid() = client_user_id);

drop policy if exists "portal waiver versions read" on public.portal_waiver_versions;
create policy "portal waiver versions read"
  on public.portal_waiver_versions for select to authenticated
  using (true);

drop policy if exists "portal bookings own" on public.portal_bookings;
create policy "portal bookings own select"
  on public.portal_bookings for select to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active());
create policy "portal bookings own insert"
  on public.portal_bookings for insert to authenticated
  with check (auth.uid() = client_user_id);
create policy "portal bookings own update"
  on public.portal_bookings for update to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active())
  with check (auth.uid() = client_user_id or public.staff_access_active());

-- Seed active waiver version
insert into public.portal_waiver_versions (version, title, body, active)
values (
  'care-waiver-v1-2026-03',
  'Service & care agreement — Legacy Canine Handling',
  $waiver$
By signing below, you agree to the following for Legacy Canine Handling (“we”, “us”) in the Baltimore area:

1. Services. You request pet sitting, dog walking, and/or related animal care for the pets listed on your account.

2. Accurate information. You will keep pet medical needs, behavior notes, emergency contacts, and vet details current and accurate.

3. Health & behavior. You confirm your pets are generally healthy enough for the requested services and that you have disclosed known bite history, aggression, or medical conditions that affect safe care.

4. Keys & access. If you provide keys, codes, or access instructions, you authorize us to use them only for agreed services.

5. Risk. Pet care involves inherent risks (illness, injury, escape, property damage). You release Legacy Canine Handling and its handlers from claims arising from ordinary care, except for gross negligence or willful misconduct.

6. Veterinary care. In an emergency we may seek veterinary care. You agree to be responsible for reasonable vet costs incurred for your pet.

7. Photos. Visit photos of your pets may be stored in your private client gallery. Marketing use of pet photos is covered separately by any media release you sign.

8. Cancellation. Please give as much notice as you can when canceling. We may decline or end services if conditions are unsafe for pets or handlers.

9. Updates. If this agreement’s version changes, you must re-sign before requesting new services.

This is a practical agreement for a small local business; it is not a substitute for advice from your own attorney.
$waiver$,
  true
)
on conflict (version) do update
  set title = excluded.title,
      body = excluded.body,
      active = true;

create or replace function public.get_active_waiver_version()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'version', v.version,
    'title', v.title,
    'body', v.body,
    'effectiveAt', v.effective_at
  )
  from public.portal_waiver_versions v
  where v.active
  order by v.effective_at desc
  limit 1;
$$;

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
    'bookings', coalesce(bookings, '[]'::jsonb)
  );
end;
$$;

create or replace function public.upsert_portal_client(profile jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.portal_clients%rowtype;
begin
  if uid is null then raise exception 'Sign-in required'; end if;
  if profile is null then raise exception 'Profile required'; end if;

  insert into public.portal_clients (
    user_id, full_name, email, phone,
    address_line1, address_line2, city, state, postal_code,
    emergency_name, emergency_phone, vet_name, vet_phone,
    onboarded_at, updated_at
  )
  values (
    uid,
    coalesce(nullif(trim(profile->>'fullName'), ''), ''),
    nullif(trim(coalesce(profile->>'email', '')), ''),
    nullif(trim(coalesce(profile->>'phone', '')), ''),
    nullif(trim(coalesce(profile->>'addressLine1', '')), ''),
    nullif(trim(coalesce(profile->>'addressLine2', '')), ''),
    nullif(trim(coalesce(profile->>'city', '')), ''),
    nullif(trim(coalesce(profile->>'state', '')), ''),
    nullif(trim(coalesce(profile->>'postalCode', '')), ''),
    nullif(trim(coalesce(profile->>'emergencyName', '')), ''),
    nullif(trim(coalesce(profile->>'emergencyPhone', '')), ''),
    nullif(trim(coalesce(profile->>'vetName', '')), ''),
    nullif(trim(coalesce(profile->>'vetPhone', '')), ''),
    case
      when coalesce(nullif(trim(profile->>'fullName'), ''), '') <> ''
       and coalesce(nullif(trim(profile->>'phone'), ''), '') <> ''
      then now()
      else null
    end,
    now()
  )
  on conflict (user_id) do update
    set full_name = excluded.full_name,
        email = coalesce(excluded.email, public.portal_clients.email),
        phone = excluded.phone,
        address_line1 = excluded.address_line1,
        address_line2 = excluded.address_line2,
        city = excluded.city,
        state = excluded.state,
        postal_code = excluded.postal_code,
        emergency_name = excluded.emergency_name,
        emergency_phone = excluded.emergency_phone,
        vet_name = excluded.vet_name,
        vet_phone = excluded.vet_phone,
        onboarded_at = coalesce(public.portal_clients.onboarded_at, excluded.onboarded_at),
        updated_at = now()
  returning * into row;

  return jsonb_build_object('ok', true, 'client', to_jsonb(row));
end;
$$;

create or replace function public.sign_portal_waiver(
  p_version text,
  p_signature_name text,
  p_ip text default null,
  p_user_agent text default null,
  p_signature_blob text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  active_ver text;
  wid uuid;
begin
  if uid is null then raise exception 'Sign-in required'; end if;
  if not exists (select 1 from public.portal_clients where user_id = uid) then
    raise exception 'Finish your profile before signing the agreement';
  end if;
  if coalesce(nullif(trim(p_signature_name), ''), '') = '' then
    raise exception 'Type your full name to sign';
  end if;

  select version into active_ver
  from public.portal_waiver_versions
  where active
  order by effective_at desc
  limit 1;

  if active_ver is null or active_ver is distinct from p_version then
    raise exception 'Waiver version is out of date. Refresh and sign again.';
  end if;

  insert into public.portal_waivers (
    client_user_id, version, signed_at, ip, user_agent, signature_name, signature_blob
  )
  values (
    uid, p_version, now(), nullif(trim(coalesce(p_ip, '')), ''),
    nullif(trim(coalesce(p_user_agent, '')), ''),
    trim(p_signature_name),
    p_signature_blob
  )
  on conflict (client_user_id, version) do update
    set signed_at = now(),
        ip = excluded.ip,
        user_agent = excluded.user_agent,
        signature_name = excluded.signature_name,
        signature_blob = coalesce(excluded.signature_blob, public.portal_waivers.signature_blob)
  returning id into wid;

  return jsonb_build_object('ok', true, 'id', wid, 'version', p_version, 'signedAt', now());
end;
$$;

create or replace function public.upsert_portal_pet(pet jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  pid uuid;
  row public.portal_pets%rowtype;
begin
  if uid is null then raise exception 'Sign-in required'; end if;
  if not exists (select 1 from public.portal_clients where user_id = uid) then
    raise exception 'Finish your profile first';
  end if;
  if coalesce(nullif(trim(pet->>'name'), ''), '') = '' then
    raise exception 'Pet name required';
  end if;

  pid := nullif(pet->>'id', '')::uuid;

  if pid is null then
    insert into public.portal_pets (
      client_user_id, name, species, breed, age_years,
      medical_notes, behavioral_notes, feeding_schedule,
      vet_name, vet_phone, photo_url
    )
    values (
      uid,
      trim(pet->>'name'),
      coalesce(nullif(trim(pet->>'species'), ''), 'dog'),
      nullif(trim(coalesce(pet->>'breed', '')), ''),
      nullif(pet->>'ageYears', '')::numeric,
      nullif(trim(coalesce(pet->>'medicalNotes', '')), ''),
      nullif(trim(coalesce(pet->>'behavioralNotes', '')), ''),
      nullif(trim(coalesce(pet->>'feedingSchedule', '')), ''),
      nullif(trim(coalesce(pet->>'vetName', '')), ''),
      nullif(trim(coalesce(pet->>'vetPhone', '')), ''),
      nullif(trim(coalesce(pet->>'photoUrl', '')), '')
    )
    returning * into row;
  else
    update public.portal_pets
    set name = trim(pet->>'name'),
        species = coalesce(nullif(trim(pet->>'species'), ''), species),
        breed = nullif(trim(coalesce(pet->>'breed', '')), ''),
        age_years = nullif(pet->>'ageYears', '')::numeric,
        medical_notes = nullif(trim(coalesce(pet->>'medicalNotes', '')), ''),
        behavioral_notes = nullif(trim(coalesce(pet->>'behavioralNotes', '')), ''),
        feeding_schedule = nullif(trim(coalesce(pet->>'feedingSchedule', '')), ''),
        vet_name = nullif(trim(coalesce(pet->>'vetName', '')), ''),
        vet_phone = nullif(trim(coalesce(pet->>'vetPhone', '')), ''),
        photo_url = coalesce(nullif(trim(coalesce(pet->>'photoUrl', '')), ''), photo_url),
        updated_at = now()
    where id = pid and client_user_id = uid
    returning * into row;
    if not found then raise exception 'Pet not found'; end if;
  end if;

  return jsonb_build_object('ok', true, 'pet', to_jsonb(row));
end;
$$;

create or replace function public.create_portal_booking(request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  waiver_ver text;
  bid uuid;
begin
  if uid is null then raise exception 'Sign-in required'; end if;

  if not exists (
    select 1 from public.portal_clients c
    where c.user_id = uid and c.onboarded_at is not null
  ) then
    raise exception 'Finish your profile before requesting a visit';
  end if;

  select version into waiver_ver
  from public.portal_waiver_versions where active
  order by effective_at desc limit 1;

  if waiver_ver is null or not exists (
    select 1 from public.portal_waivers w
    where w.client_user_id = uid and w.version = waiver_ver
  ) then
    raise exception 'Please sign the current care agreement before booking.';
  end if;

  if coalesce(nullif(trim(request->>'serviceType'), ''), '') = '' then
    raise exception 'Choose a service type';
  end if;

  insert into public.portal_bookings (
    client_user_id, pet_ids, service_type, date_start, date_end, notes, status
  )
  values (
    uid,
    coalesce(
      (
        select array_agg(x::uuid)
        from jsonb_array_elements_text(coalesce(request->'petIds', '[]'::jsonb)) as x
      ),
      '{}'::uuid[]
    ),
    trim(request->>'serviceType'),
    nullif(request->>'dateStart', '')::date,
    nullif(request->>'dateEnd', '')::date,
    nullif(trim(coalesce(request->>'notes', '')), ''),
    'requested'
  )
  returning id into bid;

  return jsonb_build_object('ok', true, 'id', bid, 'status', 'requested');
end;
$$;

grant execute on function public.get_active_waiver_version() to authenticated;
grant execute on function public.get_portal_home() to authenticated;
grant execute on function public.upsert_portal_client(jsonb) to authenticated;
grant execute on function public.sign_portal_waiver(text, text, text, text, text) to authenticated;
grant execute on function public.upsert_portal_pet(jsonb) to authenticated;
grant execute on function public.create_portal_booking(jsonb) to authenticated;
