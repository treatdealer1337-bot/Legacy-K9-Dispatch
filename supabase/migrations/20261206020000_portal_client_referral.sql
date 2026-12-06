-- How did you find Legacy K9? — portal client referral source on onboard.
-- Adds referral_source + referral_detail to portal_clients and wires upsert_portal_client.
-- Preserves invite-only checks from 20261206010000_portal_invite_only.sql.

alter table public.portal_clients
  add column if not exists referral_source text,
  add column if not exists referral_detail text;

comment on column public.portal_clients.referral_source is
  'How the client found Legacy K9: google | referral | social | other';
comment on column public.portal_clients.referral_detail is
  'Optional free text (who referred them, which social, or other details)';

create or replace function public.upsert_portal_client(profile jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.portal_clients%rowtype;
  source text;
  detail text;
begin
  if uid is null then raise exception 'Sign-in required'; end if;
  if profile is null then raise exception 'Profile required'; end if;
  if not public.portal_user_is_invited(uid) then
    raise exception 'Legacy K9 portal is invite-only. Ask Chase for an invite link.';
  end if;

  source := lower(nullif(trim(coalesce(profile->>'referralSource', '')), ''));
  if source is not null
     and source not in ('google', 'referral', 'social', 'other') then
    raise exception 'Unknown referral source';
  end if;

  detail := nullif(trim(coalesce(profile->>'referralDetail', '')), '');

  insert into public.portal_clients (
    user_id, full_name, email, phone,
    address_line1, address_line2, city, state, postal_code,
    emergency_name, emergency_phone, vet_name, vet_phone,
    referral_source, referral_detail,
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
    source,
    detail,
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
        referral_source = excluded.referral_source,
        referral_detail = excluded.referral_detail,
        invite_id = coalesce(public.portal_clients.invite_id, excluded.invite_id),
        onboarded_at = coalesce(public.portal_clients.onboarded_at, excluded.onboarded_at),
        updated_at = now()
  returning * into row;

  return jsonb_build_object('ok', true, 'client', to_jsonb(row));
end;
$$;

grant execute on function public.upsert_portal_client(jsonb) to authenticated;
