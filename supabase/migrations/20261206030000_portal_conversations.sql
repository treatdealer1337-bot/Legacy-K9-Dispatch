-- In-app K9 messaging: staff (dispatch) ↔ portal clients.
-- Lets handlers screen pending / unconfirmed portal clients without sharing a personal phone.
-- Chase must apply this migration on live Supabase before messaging works in production.

create table if not exists public.portal_conversations (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references public.portal_clients (user_id) on delete cascade,
  booking_id uuid references public.portal_bookings (id) on delete set null,
  subject text,
  status text not null default 'open'
    check (status in ('open', 'closed')),
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_user_id)
);

create table if not exists public.portal_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.portal_conversations (id) on delete cascade,
  sender_role text not null check (sender_role in ('staff', 'client')),
  sender_user_id uuid,
  body text not null,
  created_at timestamptz not null default now(),
  constraint portal_messages_body_len check (
    char_length(trim(body)) between 1 and 4000
  )
);

create table if not exists public.portal_conversation_reads (
  conversation_id uuid not null references public.portal_conversations (id) on delete cascade,
  reader_role text not null check (reader_role in ('staff', 'client')),
  reader_user_id uuid,
  last_read_at timestamptz not null default now()
);

create unique index if not exists portal_conversation_reads_staff_uq
  on public.portal_conversation_reads (conversation_id)
  where reader_role = 'staff';

create unique index if not exists portal_conversation_reads_client_uq
  on public.portal_conversation_reads (conversation_id, reader_user_id)
  where reader_role = 'client' and reader_user_id is not null;

create index if not exists portal_conversations_last_msg_idx
  on public.portal_conversations (last_message_at desc nulls last);

create index if not exists portal_messages_conversation_idx
  on public.portal_messages (conversation_id, created_at);

alter table public.portal_conversations enable row level security;
alter table public.portal_messages enable row level security;
alter table public.portal_conversation_reads enable row level security;

revoke all on public.portal_conversations from anon;
revoke all on public.portal_messages from anon;
revoke all on public.portal_conversation_reads from anon;

grant select, insert, update on public.portal_conversations to authenticated;
grant select, insert on public.portal_messages to authenticated;
grant select, insert, update on public.portal_conversation_reads to authenticated;

drop policy if exists "portal conversations select" on public.portal_conversations;
create policy "portal conversations select"
  on public.portal_conversations for select to authenticated
  using (auth.uid() = client_user_id or public.staff_access_active());

drop policy if exists "portal conversations insert staff" on public.portal_conversations;
create policy "portal conversations insert staff"
  on public.portal_conversations for insert to authenticated
  with check (public.staff_access_active());

drop policy if exists "portal conversations update" on public.portal_conversations;
create policy "portal conversations update"
  on public.portal_conversations for update to authenticated
  using (public.staff_access_active() or auth.uid() = client_user_id)
  with check (public.staff_access_active() or auth.uid() = client_user_id);

drop policy if exists "portal messages select" on public.portal_messages;
create policy "portal messages select"
  on public.portal_messages for select to authenticated
  using (
    public.staff_access_active()
    or exists (
      select 1
      from public.portal_conversations c
      where c.id = conversation_id
        and c.client_user_id = auth.uid()
    )
  );

drop policy if exists "portal messages insert" on public.portal_messages;
create policy "portal messages insert"
  on public.portal_messages for insert to authenticated
  with check (
    (
      sender_role = 'staff'
      and public.staff_access_active()
      and exists (
        select 1 from public.portal_conversations c where c.id = conversation_id
      )
    )
    or (
      sender_role = 'client'
      and sender_user_id = auth.uid()
      and exists (
        select 1
        from public.portal_conversations c
        where c.id = conversation_id
          and c.client_user_id = auth.uid()
          and c.status = 'open'
      )
    )
  );

drop policy if exists "portal conversation reads select" on public.portal_conversation_reads;
create policy "portal conversation reads select"
  on public.portal_conversation_reads for select to authenticated
  using (
    public.staff_access_active()
    or (
      reader_role = 'client'
      and reader_user_id = auth.uid()
      and exists (
        select 1
        from public.portal_conversations c
        where c.id = conversation_id
          and c.client_user_id = auth.uid()
      )
    )
  );

drop policy if exists "portal conversation reads write" on public.portal_conversation_reads;
create policy "portal conversation reads write"
  on public.portal_conversation_reads for all to authenticated
  using (
    public.staff_access_active()
    or (reader_role = 'client' and reader_user_id = auth.uid())
  )
  with check (
    public.staff_access_active()
    or (
      reader_role = 'client'
      and reader_user_id = auth.uid()
      and exists (
        select 1
        from public.portal_conversations c
        where c.id = conversation_id
          and c.client_user_id = auth.uid()
      )
    )
  );

create or replace function public.portal_messages_touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.portal_conversations
  set last_message_at = new.created_at,
      updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists portal_messages_touch_conversation on public.portal_messages;
create trigger portal_messages_touch_conversation
  after insert on public.portal_messages
  for each row execute function public.portal_messages_touch_conversation();

-- Staff: open (or reuse) a thread and optionally send the first message.
create or replace function public.start_portal_conversation(
  p_client_user_id uuid,
  p_booking_id uuid default null,
  p_body text default null,
  p_subject text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  conv public.portal_conversations%rowtype;
  msg public.portal_messages%rowtype;
  body_trim text := nullif(trim(coalesce(p_body, '')), '');
  subject_trim text := nullif(trim(coalesce(p_subject, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Sign-in required';
  end if;
  if not public.staff_access_active() then
    raise exception 'Staff access required to message portal clients';
  end if;
  if p_client_user_id is null then
    raise exception 'Portal client required';
  end if;
  if not exists (
    select 1 from public.portal_clients c where c.user_id = p_client_user_id
  ) then
    raise exception 'Portal client not found';
  end if;

  insert into public.portal_conversations (client_user_id, booking_id, subject)
  values (
    p_client_user_id,
    p_booking_id,
    coalesce(subject_trim, 'Legacy K9 · meet & greet')
  )
  on conflict (client_user_id) do update
    set booking_id = coalesce(excluded.booking_id, public.portal_conversations.booking_id),
        subject = coalesce(excluded.subject, public.portal_conversations.subject),
        status = 'open',
        updated_at = now()
  returning * into conv;

  if body_trim is not null then
    insert into public.portal_messages (
      conversation_id, sender_role, sender_user_id, body
    )
    values (conv.id, 'staff', auth.uid(), left(body_trim, 4000))
    returning * into msg;

    delete from public.portal_conversation_reads
    where conversation_id = conv.id and reader_role = 'staff';
    insert into public.portal_conversation_reads (
      conversation_id, reader_role, reader_user_id, last_read_at
    )
    values (conv.id, 'staff', null, now());
  end if;

  return jsonb_build_object(
    'ok', true,
    'conversationId', conv.id,
    'clientUserId', conv.client_user_id,
    'bookingId', conv.booking_id,
    'subject', conv.subject,
    'status', conv.status,
    'messageId', msg.id
  );
end;
$$;

revoke all on function public.start_portal_conversation(uuid, uuid, text, text) from public;
grant execute on function public.start_portal_conversation(uuid, uuid, text, text)
  to authenticated;

comment on function public.start_portal_conversation(uuid, uuid, text, text) is
  'Staff: open or reuse a K9 portal conversation; optional first message body.';

create or replace function public.mark_portal_conversation_read(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  is_staff boolean := public.staff_access_active();
  conv public.portal_conversations%rowtype;
begin
  if uid is null then
    raise exception 'Sign-in required';
  end if;

  select * into conv
  from public.portal_conversations
  where id = p_conversation_id;

  if not found then
    raise exception 'Conversation not found';
  end if;

  if is_staff then
    delete from public.portal_conversation_reads
    where conversation_id = p_conversation_id and reader_role = 'staff';
    insert into public.portal_conversation_reads (
      conversation_id, reader_role, reader_user_id, last_read_at
    )
    values (p_conversation_id, 'staff', null, now());
  elsif conv.client_user_id = uid then
    delete from public.portal_conversation_reads
    where conversation_id = p_conversation_id
      and reader_role = 'client'
      and reader_user_id = uid;
    insert into public.portal_conversation_reads (
      conversation_id, reader_role, reader_user_id, last_read_at
    )
    values (p_conversation_id, 'client', uid, now());
  else
    raise exception 'Not allowed';
  end if;

  return jsonb_build_object('ok', true, 'conversationId', p_conversation_id);
end;
$$;

revoke all on function public.mark_portal_conversation_read(uuid) from public;
grant execute on function public.mark_portal_conversation_read(uuid) to authenticated;

create or replace function public.close_portal_conversation(
  p_conversation_id uuid,
  p_body text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  body_trim text := nullif(trim(coalesce(p_body, '')), '');
  conv public.portal_conversations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign-in required';
  end if;
  if not public.staff_access_active() then
    raise exception 'Staff access required';
  end if;

  update public.portal_conversations
  set status = 'closed', updated_at = now()
  where id = p_conversation_id
  returning * into conv;

  if not found then
    raise exception 'Conversation not found';
  end if;

  if body_trim is not null then
    insert into public.portal_messages (
      conversation_id, sender_role, sender_user_id, body
    )
    values (conv.id, 'staff', auth.uid(), left(body_trim, 4000));
  end if;

  return jsonb_build_object(
    'ok', true,
    'conversationId', conv.id,
    'status', conv.status
  );
end;
$$;

revoke all on function public.close_portal_conversation(uuid, text) from public;
grant execute on function public.close_portal_conversation(uuid, text) to authenticated;

create or replace function public.portal_client_unread_message_count()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  total int := 0;
begin
  if uid is null then
    return 0;
  end if;

  select coalesce(sum(cnt), 0)::int into total
  from (
    select count(m.id) as cnt
    from public.portal_conversations c
    join public.portal_messages m on m.conversation_id = c.id
    left join public.portal_conversation_reads r
      on r.conversation_id = c.id
     and r.reader_role = 'client'
     and r.reader_user_id = uid
    where c.client_user_id = uid
      and m.sender_role = 'staff'
      and m.created_at > coalesce(r.last_read_at, 'epoch'::timestamptz)
    group by c.id
  ) q;

  return total;
end;
$$;

revoke all on function public.portal_client_unread_message_count() from public;
grant execute on function public.portal_client_unread_message_count() to authenticated;

comment on table public.portal_conversations is
  'One K9 messaging thread per portal client (staff ↔ client).';
comment on table public.portal_messages is
  'Messages inside a portal conversation. Staff sender_role avoids sharing personal phone.';
