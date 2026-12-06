import { clientSupabase } from './supabase'

export type PortalMessageSender = 'staff' | 'client'

export interface ClientConversationSummary {
  id: string
  subject: string | null
  status: 'open' | 'closed'
  lastMessageAt: string | null
  lastPreview: string | null
  unreadFromStaff: number
}

export interface ClientPortalMessage {
  id: string
  conversationId: string
  senderRole: PortalMessageSender
  body: string
  createdAt: string
}

export async function fetchPortalUnreadMessageCount(): Promise<number> {
  const { data, error } = await clientSupabase.rpc(
    'portal_client_unread_message_count',
  )
  if (error) throw error
  return typeof data === 'number' ? data : Number(data) || 0
}

export async function listMyPortalConversations(): Promise<
  ClientConversationSummary[]
> {
  const { data: convs, error } = await clientSupabase
    .from('portal_conversations')
    .select('id, subject, status, last_message_at')
    .order('last_message_at', { ascending: false, nullsFirst: false })
  if (error) throw error
  const rows = convs ?? []
  if (rows.length === 0) return []

  const ids = rows.map((r) => r.id as string)
  const { data: messages } = await clientSupabase
    .from('portal_messages')
    .select('conversation_id, sender_role, body, created_at')
    .in('conversation_id', ids)
    .order('created_at', { ascending: false })

  const { data: session } = await clientSupabase.auth.getSession()
  const uid = session.session?.user.id
  const { data: reads } = uid
    ? await clientSupabase
        .from('portal_conversation_reads')
        .select('conversation_id, last_read_at')
        .eq('reader_role', 'client')
        .eq('reader_user_id', uid)
        .in('conversation_id', ids)
    : { data: [] }

  const readMap = new Map(
    (reads ?? []).map((r) => [
      r.conversation_id as string,
      r.last_read_at as string,
    ]),
  )

  const lastByConv = new Map<string, { body: string; createdAt: string }>()
  const unreadByConv = new Map<string, number>()
  for (const m of messages ?? []) {
    const cid = m.conversation_id as string
    if (!lastByConv.has(cid)) {
      lastByConv.set(cid, {
        body: m.body as string,
        createdAt: m.created_at as string,
      })
    }
    if (m.sender_role === 'staff') {
      const lastRead = readMap.get(cid)
      const created = m.created_at as string
      if (!lastRead || created > lastRead) {
        unreadByConv.set(cid, (unreadByConv.get(cid) ?? 0) + 1)
      }
    }
  }

  return rows.map((r) => {
    const id = r.id as string
    const last = lastByConv.get(id)
    return {
      id,
      subject: (r.subject as string | null) ?? null,
      status: (r.status as 'open' | 'closed') ?? 'open',
      lastMessageAt:
        (r.last_message_at as string | null) ?? last?.createdAt ?? null,
      lastPreview: last?.body ?? null,
      unreadFromStaff: unreadByConv.get(id) ?? 0,
    }
  })
}

export async function listMyPortalMessages(
  conversationId: string,
): Promise<ClientPortalMessage[]> {
  const { data, error } = await clientSupabase
    .from('portal_messages')
    .select('id, conversation_id, sender_role, body, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => ({
    id: row.id as string,
    conversationId: row.conversation_id as string,
    senderRole: row.sender_role as PortalMessageSender,
    body: row.body as string,
    createdAt: row.created_at as string,
  }))
}

export async function markMyConversationRead(
  conversationId: string,
): Promise<void> {
  const { error } = await clientSupabase.rpc('mark_portal_conversation_read', {
    p_conversation_id: conversationId,
  })
  if (error) throw error
}

export async function sendClientPortalMessage(
  conversationId: string,
  body: string,
): Promise<ClientPortalMessage> {
  const trimmed = body.trim()
  if (!trimmed) throw new Error('Message cannot be empty')
  const { data: session } = await clientSupabase.auth.getSession()
  const uid = session.session?.user.id
  if (!uid) throw new Error('Sign in to reply')
  const { data, error } = await clientSupabase
    .from('portal_messages')
    .insert({
      conversation_id: conversationId,
      sender_role: 'client',
      sender_user_id: uid,
      body: trimmed.slice(0, 4000),
    })
    .select('id, conversation_id, sender_role, body, created_at')
    .single()
  if (error) throw error
  await markMyConversationRead(conversationId)
  return {
    id: data.id as string,
    conversationId: data.conversation_id as string,
    senderRole: data.sender_role as PortalMessageSender,
    body: data.body as string,
    createdAt: data.created_at as string,
  }
}
