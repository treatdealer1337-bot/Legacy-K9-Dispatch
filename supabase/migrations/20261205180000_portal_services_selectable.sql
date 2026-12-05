-- Enable portal service selection flag on home payload.
-- Rates remain custom per client (no standard public price list).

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
    'servicesSelectable', true,
    'walkIntake', walk_intake,
    'sittingIntake', sitting_intake,
    'sittingDays', coalesce(sitting_days, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_portal_home() to authenticated;
