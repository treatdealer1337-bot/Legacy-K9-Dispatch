import { ensureStaffAuthSession } from './staffPin'
import { supabase } from './supabase'

export type PortalMessageSender = 'staff' | 'client'

export interface PortalConversationSummary {
  id: string
  clientUserId: string
  clientName: string | null
  clientEmail: string | null
  bookingId: string | null
  subject: string | null
  status: 'open' | 'closed'
  lastMessageAt: string | null
  lastPreview: string | null
  unreadFromClient: number
}

export interface PortalMessage {
  id: string
  conversationId: string
  senderRole: PortalMessageSender
  senderUserId: string | null
  body: string
  createdAt: string
}

export interface StartedPortalConversation {
  ok: boolean
  conversationId: string
  clientUserId: string
  bookingId: string | null
  subject: string | null
  status: string
  messageId: string | null
}

/** Quick-insert screening / decline copy for handlers (K9 wording). */
export const STAFF_MESSAGE_TEMPLATES = [
  {
    id: 'hear-about',
    label: 'How did you hear?',
    body: `Hi! Thanks for reaching out to Legacy K9 Handling. Before we set a meet-and-greet — how did you hear about us?`,
  },
  {
    id: 'service-area',
    label: 'Service-area fit',
    body: `Quick check on service-area fit: can you confirm the address where you'd need Legacy K9 care, and the neighborhood? We want to make sure we're a good match before scheduling.`,
  },
  {
    id: 'polite-decline',
    label: 'Polite decline',
    body: `Thank you for your interest in Legacy K9 Handling. After reviewing your request, we aren't able to take this on right now. We appreciate you reaching out and wish you and your K9 the best.`,
    closes: true,
  },
] as const

export async function startStaffPortalConversation(opts: {
  clientUserId: string
  bookingId?: string | null
  body?: string
  subject?: string
}): Promise<StartedPortalConversation> {
  await ensureStaffAuthSession()
  const { data, error } = await supabase.rpc('start_portal_conversation', {
    p_client_user_id: opts.clientUserId,
    p_booking_id: opts.bookingId ?? null,
    p_body: opts.body?.trim() || null,
    p_subject: opts.subject?.trim() || null,
  })
  if (error) throw error
  return data as StartedPortalConversation
}

export async function closeStaffPortalConversation(
  conversationId: string,
  body?: string,
): Promise<void> {
  await ensureStaffAuthSession()
  const { error } = await supabase.rpc('close_portal_conversation', {
    p_conversation_id: conversationId,
    p_body: body?.trim() || null,
  })
  if (error) throw error
}

export async function markStaffConversationRead(
  conversationId: string,
): Promise<void> {
  await ensureStaffAuthSession()
  const { error } = await supabase.rpc('mark_portal_conversation_read', {
    p_conversation_id: conversationId,
  })
  if (error) throw error
}

export async function sendStaffPortalMessage(
  conversationId: string,
  body: string,
): Promise<PortalMessage> {
  await ensureStaffAuthSession()
  const trimmed = body.trim()
  if (!trimmed) throw new Error('Message cannot be empty')
  const { data: session } = await supabase.auth.getSession()
  const { data, error } = await supabase
    .from('portal_messages')
    .insert({
      conversation_id: conversationId,
      sender_role: 'staff',
      sender_user_id: session.session?.user.id ?? null,
      body: trimmed.slice(0, 4000),
    })
    .select('id, conversation_id, sender_role, sender_user_id, body, created_at')
    .single()
  if (error) throw error
  await markStaffConversationRead(conversationId)
  return mapMessage(data)
}

export async function listStaffPortalConversations(): Promise<
  PortalConversationSummary[]
> {
  await ensureStaffAuthSession()
  const { data: convs, error } = await supabase
    .from('portal_conversations')
    .select(
      'id, client_user_id, booking_id, subject, status, last_message_at, created_at',
    )
    .order('last_message_at', { ascending: false, nullsFirst: false })
  if (error) throw error
  const rows = convs ?? []
  if (rows.length === 0) return []

  const clientIds = [...new Set(rows.map((r) => r.client_user_id as string))]
  const { data: clients } = await supabase
    .from('portal_clients')
    .select('user_id, full_name, email')
    .in('user_id', clientIds)
  const clientMap = new Map(
    (clients ?? []).map((c) => [
      c.user_id as string,
      {
        name: (c.full_name as string | null) ?? null,
        email: (c.email as string | null) ?? null,
      },
    ]),
  )

  const ids = rows.map((r) => r.id as string)
  const { data: messages } = await supabase
    .from('portal_messages')
    .select('id, conversation_id, sender_role, body, created_at')
    .in('conversation_id', ids)
    .order('created_at', { ascending: false })

  const { data: reads } = await supabase
    .from('portal_conversation_reads')
    .select('conversation_id, last_read_at')
    .eq('reader_role', 'staff')
    .in('conversation_id', ids)

  const readMap = new Map(
    (reads ?? []).map((r) => [
      r.conversation_id as string,
      r.last_read_at as string,
    ]),
  )

  const lastByConv = new Map<
    string,
    { body: string; createdAt: string; senderRole: string }
  >()
  const unreadByConv = new Map<string, number>()
  for (const m of messages ?? []) {
    const cid = m.conversation_id as string
    if (!lastByConv.has(cid)) {
      lastByConv.set(cid, {
        body: m.body as string,
        createdAt: m.created_at as string,
        senderRole: m.sender_role as string,
      })
    }
    if (m.sender_role === 'client') {
      const lastRead = readMap.get(cid)
      const created = m.created_at as string
      if (!lastRead || created > lastRead) {
        unreadByConv.set(cid, (unreadByConv.get(cid) ?? 0) + 1)
      }
    }
  }

  return rows.map((r) => {
    const id = r.id as string
    const client = clientMap.get(r.client_user_id as string)
    const last = lastByConv.get(id)
    return {
      id,
      clientUserId: r.client_user_id as string,
      clientName: client?.name ?? null,
      clientEmail: client?.email ?? null,
      bookingId: (r.booking_id as string | null) ?? null,
      subject: (r.subject as string | null) ?? null,
      status: (r.status as 'open' | 'closed') ?? 'open',
      lastMessageAt:
        (r.last_message_at as string | null) ?? last?.createdAt ?? null,
      lastPreview: last?.body ?? null,
      unreadFromClient: unreadByConv.get(id) ?? 0,
    }
  })
}

export async function listStaffPortalMessages(
  conversationId: string,
): Promise<PortalMessage[]> {
  await ensureStaffAuthSession()
  const { data, error } = await supabase
    .from('portal_messages')
    .select('id, conversation_id, sender_role, sender_user_id, body, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map(mapMessage)
}

function mapMessage(row: Record<string, unknown>): PortalMessage {
  return {
    id: row.id as string,
    conversationId: row.conversation_id as string,
    senderRole: row.sender_role as PortalMessageSender,
    senderUserId: (row.sender_user_id as string | null) ?? null,
    body: row.body as string,
    createdAt: row.created_at as string,
  }
}
