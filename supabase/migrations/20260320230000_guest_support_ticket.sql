-- Guest (anon) support tickets for pre-auth access blockers.
-- Still routes to Chase first (status = open). Access category is agent-eligible.

create or replace function public.submit_guest_support_ticket(ticket jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tid uuid;
  recent int;
  cat text := coalesce(nullif(ticket->>'category', ''), 'access');
  escalate boolean := coalesce((ticket->>'escalateToAgent')::boolean, cat = 'access');
begin
  if ticket is null or coalesce(ticket->>'title', '') = '' or coalesce(ticket->>'body', '') = '' then
    raise exception 'Title and description are required';
  end if;

  if cat not in ('bug', 'request', 'access', 'other') then
    cat := 'other';
  end if;

  -- Coarse IP-less rate limit: max 8 guest tickets in 10 minutes globally.
  select count(*) into recent
  from public.support_tickets
  where client_user_id is null
    and created_at > now() - interval '10 minutes';
  if recent >= 8 then
    raise exception 'Too many guest tickets right now. Please email Chase directly or try again shortly.';
  end if;

  insert into public.support_tickets (
    household_id, client_user_id, reporter_name, reporter_contact,
    category, title, body, status, agent_eligible, payload
  )
  values (
    null,
    null,
    coalesce(nullif(ticket->>'reporterName', ''), 'Guest'),
    ticket->>'reporterContact',
    cat,
    left(trim(ticket->>'title'), 160),
    left(trim(ticket->>'body'), 8000),
    'open',
    escalate,
    coalesce(ticket->'payload', '{}'::jsonb) || jsonb_build_object(
      'guest', true,
      'routeTo', 'chase_first',
      'escalateToAgentIfAccessBlocked', escalate,
      'userAgent', ticket->>'userAgent',
      'path', ticket->>'path',
      'submittedAt', now()
    )
  )
  returning id into tid;

  return jsonb_build_object('ok', true, 'id', tid, 'status', 'open', 'routeTo', 'chase_first');
end;
$$;

revoke all on function public.submit_guest_support_ticket(jsonb) from public;
grant execute on function public.submit_guest_support_ticket(jsonb) to anon, authenticated;

comment on function public.submit_guest_support_ticket(jsonb) is
  'Pre-auth help tickets: open for Chase first; access blockers marked agent_eligible.';
