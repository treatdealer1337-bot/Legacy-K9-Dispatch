-- Invite-only Legacy K9 client portal.
-- Open signup is blocked at RPC + RLS; Chase issues one-time invite tokens.

-- Note: redeemed_by is uuid without FK to auth.users — that FK has caused
-- full-script transaction rollbacks in the SQL Editor (CREATE then vanishes).
create table if not exists public.portal_invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  label text,
  email text,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  redeemed_at timestamptz,
  redeemed_by uuid
);

create index if not exists portal_invites_token_idx
  on public.portal_invites (token);

create index if not exists portal_invites_redeemed_by_idx
  on public.portal_invites (redeemed_by);

alter table public.portal_clients
  add column if not exists invite_id uuid references public.portal_invites (id);

alter table public.portal_invites enable row level security;

revoke all on public.portal_invites from anon;
revoke all on public.portal_invites from authenticated;

-- Staff can list invites they issued (via RPC); clients never read the table directly.
drop policy if exists "portal invites staff select" on public.portal_invites;
create policy "portal invites staff select"
  on public.portal_invites for select to authenticated
  using (public.staff_access_active());

grant select on public.portal_invites to authenticated;

create or replace function public.portal_user_is_invited(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select uid is not null and (
    exists (
      select 1
      from public.portal_invites i
      where i.redeemed_by = uid
        and i.redeemed_at is not null
    )
    or exists (
      select 1
      from public.portal_clients c
      where c.user_id = uid
        and c.invite_id is not null
    )
  );
$$;

revoke all on function public.portal_user_is_invited(uuid) from public;
grant execute on function public.portal_user_is_invited(uuid) to authenticated;

-- Grandfather anyone who already has a portal profile (pre-invite lock).
do $$
declare
  r record;
  new_id uuid;
  tok text;
begin
  for r in
    select user_id
    from public.portal_clients
    where invite_id is null
  loop
    tok := 'LEGACY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    insert into public.portal_invites (token, label, redeemed_at, redeemed_by)
    values (tok, 'Grandfathered existing K9 portal client', now(), r.user_id)
    returning id into new_id;

    update public.portal_clients
    set invite_id = new_id
    where user_id = r.user_id;
  end loop;
end $$;

create or replace function public.create_portal_invite(
  p_label text default null,
  p_email text default null,
  p_expires_days integer default 14
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  days int := greatest(coalesce(p_expires_days, 14), 1);
  tok text;
  row public.portal_invites%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign-in required';
  end if;
  if not public.staff_access_active() then
    raise exception 'Staff access required to issue K9 portal invites';
  end if;

  tok := 'K9-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.portal_invites (token, label, email, expires_at)
  values (
    tok,
    nullif(trim(coalesce(p_label, '')), ''),
    lower(nullif(trim(coalesce(p_email, '')), '')),
    now() + make_interval(days => days)
  )
  returning * into row;

  return jsonb_build_object(
    'ok', true,
    'id', row.id,
    'token', row.token,
    'label', row.label,
    'email', row.email,
    'expiresAt', row.expires_at,
    'path', '/client.html?invite=' || row.token
  );
end;
$$;

create or replace function public.peek_portal_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.portal_invites%rowtype;
  normalized text := upper(trim(coalesce(p_token, '')));
begin
  if normalized = '' then
    return jsonb_build_object('ok', true, 'valid', false, 'reason', 'missing');
  end if;

  select * into row
  from public.portal_invites
  where upper(token) = normalized;

  if not found then
    return jsonb_build_object('ok', true, 'valid', false, 'reason', 'unknown');
  end if;

  if row.redeemed_at is not null then
    return jsonb_build_object('ok', true, 'valid', false, 'reason', 'redeemed');
  end if;

  if row.expires_at is not null and row.expires_at < now() then
    return jsonb_build_object('ok', true, 'valid', false, 'reason', 'expired');
  end if;

  return jsonb_build_object(
    'ok', true,
    'valid', true,
    'emailLocked', row.email is not null,
    'emailHint', case
      when row.email is null then null
      else left(row.email, 2) || '…@' || split_part(row.email, '@', 2)
    end,
    'expiresAt', row.expires_at,
    'label', row.label
  );
end;
$$;

create or replace function public.redeem_portal_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  normalized text := upper(trim(coalesce(p_token, '')));
  row public.portal_invites%rowtype;
  user_email text;
  client public.portal_clients%rowtype;
begin
  if uid is null then
    raise exception 'Sign-in required';
  end if;
  if normalized = '' then
    raise exception 'Invite code required';
  end if;

  -- Already invited — idempotent success.
  if public.portal_user_is_invited(uid) then
    select * into client from public.portal_clients where user_id = uid;
    return jsonb_build_object(
      'ok', true,
      'alreadyInvited', true,
      'client', case when client.user_id is null then null else to_jsonb(client) end
    );
  end if;

  select * into row
  from public.portal_invites
  where upper(token) = normalized
  for update;

  if not found then
    raise exception 'That invite code is not valid';
  end if;
  if row.redeemed_at is not null then
    raise exception 'That invite was already used';
  end if;
  if row.expires_at is not null and row.expires_at < now() then
    raise exception 'That invite has expired. Ask Chase for a fresh K9 portal invite.';
  end if;

  select lower(coalesce(email, '')) into user_email
  from auth.users
  where id = uid;

  if row.email is not null and row.email is distinct from user_email then
    raise exception 'This invite is locked to a different email. Sign in with the invited address.';
  end if;

  update public.portal_invites
  set redeemed_at = now(),
      redeemed_by = uid
  where id = row.id;

  insert into public.portal_clients (user_id, email, invite_id, updated_at)
  values (uid, nullif(user_email, ''), row.id, now())
  on conflict (user_id) do update
    set invite_id = coalesce(public.portal_clients.invite_id, excluded.invite_id),
        email = coalesce(public.portal_clients.email, excluded.email),
        updated_at = now()
  returning * into client;

  return jsonb_build_object('ok', true, 'client', to_jsonb(client), 'token', row.token);
end;
$$;

create or replace function public.list_portal_invites(p_limit integer default 25)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 25), 1), 100);
  rows jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign-in required';
  end if;
  if not public.staff_access_active() then
    raise exception 'Staff access required';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'token', i.token,
        'label', i.label,
        'email', i.email,
        'createdAt', i.created_at,
        'expiresAt', i.expires_at,
        'redeemedAt', i.redeemed_at,
        'redeemedBy', i.redeemed_by,
        'path', '/client.html?invite=' || i.token
      )
      order by i.created_at desc
    ),
    '[]'::jsonb
  )
  into rows
  from (
    select *
    from public.portal_invites
    order by created_at desc
    limit lim
  ) i;

  return jsonb_build_object('ok', true, 'invites', rows);
end;
$$;

-- Harden direct table inserts (RPC is security definer and still works).
drop policy if exists "portal clients own insert" on public.portal_clients;
create policy "portal clients own insert"
  on public.portal_clients for insert to authenticated
  with check (
    auth.uid() = user_id
    and public.portal_user_is_invited(auth.uid())
  );

drop policy if exists "portal bookings own insert" on public.portal_bookings;
create policy "portal bookings own insert"
  on public.portal_bookings for insert to authenticated
  with check (
    auth.uid() = client_user_id
    and public.portal_user_is_invited(auth.uid())
  );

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
  if not public.portal_user_is_invited(uid) then
    raise exception 'Legacy K9 portal is invite-only. Ask Chase for an invite link.';
  end if;

  insert into public.portal_clients (
    user_id, full_name, email, phone,
    address_line1, address_line2, city, state, postal_code,
    emergency_name, emergency_phone, vet_name, vet_phone,
    invite_id, onboarded_at, updated_at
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
    coalesce(
      (select c.invite_id from public.portal_clients c where c.user_id = uid),
      (
        select i.id
        from public.portal_invites i
        where i.redeemed_by = uid and i.redeemed_at is not null
        order by i.redeemed_at desc
        limit 1
      )
    ),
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
        invite_id = coalesce(public.portal_clients.invite_id, excluded.invite_id),
        onboarded_at = coalesce(public.portal_clients.onboarded_at, excluded.onboarded_at),
        updated_at = now()
  returning * into row;

  return jsonb_build_object('ok', true, 'client', to_jsonb(row));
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

  if not public.portal_user_is_invited(uid) then
    raise exception 'Legacy K9 portal is invite-only. Ask Chase for an invite link.';
  end if;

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
  invited boolean := false;
begin
  if uid is null then
    raise exception 'Sign-in required';
  end if;

  invited := public.portal_user_is_invited(uid);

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
    'invited', invited,
    'client', case when client.user_id is null then null else to_jsonb(client) end,
    'onboarded', client.onboarded_at is not null
      and coalesce(client.full_name, '') <> ''
      and coalesce(client.phone, '') <> '',
    'waiver', public.get_active_waiver_version(),
    'waiverSigned', signed,
    'canBook', invited
      and signed
      and client.onboarded_at is not null
      and coalesce(client.full_name, '') <> '',
    'pets', coalesce(pets, '[]'::jsonb),
    'bookings', coalesce(bookings, '[]'::jsonb),
    'servicesSelectable', true,
    'walkIntake', walk_intake,
    'sittingIntake', sitting_intake,
    'sittingDays', coalesce(sitting_days, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.create_portal_invite(text, text, integer) to authenticated;
grant execute on function public.peek_portal_invite(text) to anon, authenticated;
grant execute on function public.redeem_portal_invite(text) to authenticated;
grant execute on function public.list_portal_invites(integer) to authenticated;
grant execute on function public.upsert_portal_client(jsonb) to authenticated;
grant execute on function public.create_portal_booking(jsonb) to authenticated;
grant execute on function public.get_portal_home() to authenticated;
