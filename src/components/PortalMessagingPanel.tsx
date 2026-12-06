import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  STAFF_MESSAGE_TEMPLATES,
  closeStaffPortalConversation,
  listStaffPortalConversations,
  listStaffPortalMessages,
  markStaffConversationRead,
  sendStaffPortalMessage,
  startStaffPortalConversation,
  type PortalConversationSummary,
  type PortalMessage,
} from '../lib/portalMessaging'
import { MoreSubHead } from './MorePanel'

interface PortalMessagingPanelProps {
  onBack: () => void
  /** Open this conversation when provided (e.g. from pending portal detail). */
  initialConversationId?: string | null
  /** Start / focus a thread for this portal client. */
  seedClientUserId?: string | null
  seedBookingId?: string | null
  seedClientName?: string | null
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

/**
 * Staff inbox for Legacy K9 portal messaging — screen pending clients
 * without sharing a personal phone number.
 */
export function PortalMessagingPanel({
  onBack,
  initialConversationId = null,
  seedClientUserId = null,
  seedBookingId = null,
  seedClientName = null,
}: PortalMessagingPanelProps) {
  const [conversations, setConversations] = useState<
    PortalConversationSummary[]
  >([])
  const [activeId, setActiveId] = useState<string | null>(
    initialConversationId,
  )
  const [messages, setMessages] = useState<PortalMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const seedOnce = useRef({
    clientUserId: seedClientUserId,
    bookingId: seedBookingId,
    clientName: seedClientName,
    conversationId: initialConversationId,
  })

  const refreshList = useCallback(async () => {
    const rows = await listStaffPortalConversations()
    setConversations(rows)
    return rows
  }, [])

  const openConversation = useCallback(async (id: string) => {
    setActiveId(id)
    setError(null)
    try {
      const msgs = await listStaffPortalMessages(id)
      setMessages(msgs)
      await markStaffConversationRead(id)
      setConversations((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, unreadFromClient: 0 } : c,
        ),
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load messages',
      )
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const seed = seedOnce.current
    async function boot() {
      setLoading(true)
      setError(null)
      try {
        if (seed.clientUserId) {
          const started = await startStaffPortalConversation({
            clientUserId: seed.clientUserId,
            bookingId: seed.bookingId,
            subject: seed.clientName
              ? `Legacy K9 · ${seed.clientName}`
              : undefined,
          })
          if (cancelled) return
          await refreshList()
          if (cancelled) return
          await openConversation(started.conversationId)
        } else {
          const rows = await refreshList()
          if (cancelled) return
          const focus = seed.conversationId ?? rows[0]?.id ?? null
          if (focus) await openConversation(focus)
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not open K9 messages — unlock staff PIN / apply messaging migration.',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [refreshList, openConversation])

  const active = conversations.find((c) => c.id === activeId) ?? null

  async function onSend(e: FormEvent) {
    e.preventDefault()
    if (!activeId || !draft.trim()) return
    setBusy(true)
    setError(null)
    try {
      const msg = await sendStaffPortalMessage(activeId, draft)
      setMessages((prev) => [...prev, msg])
      setDraft('')
      await refreshList()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send')
    } finally {
      setBusy(false)
    }
  }

  async function applyTemplate(templateId: string) {
    const template = STAFF_MESSAGE_TEMPLATES.find((t) => t.id === templateId)
    if (!template || !activeId) return
    setBusy(true)
    setError(null)
    try {
      if ('closes' in template && template.closes) {
        await closeStaffPortalConversation(activeId, template.body)
        const msgs = await listStaffPortalMessages(activeId)
        setMessages(msgs)
        await refreshList()
      } else {
        setDraft(template.body)
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not apply template',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="more-destination portal-messaging" aria-label="K9 messages">
      <MoreSubHead title="K9 messages" onBack={onBack}>
        <p>
          Message portal clients from the board — no personal phone number
          shared. Use screening questions or a polite decline when needed.
        </p>
      </MoreSubHead>

      {error ? (
        <p className="pending-portal-error" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="actionable-empty-note" role="status">
          Loading conversations…
        </p>
      ) : (
        <div className="portal-msg-layout">
          <aside className="portal-msg-list" aria-label="Conversations">
            {conversations.length === 0 ? (
              <p className="pending-portal-muted">
                No threads yet. Open a pending portal client and tap Message
                client.
              </p>
            ) : (
              <ul>
                {conversations.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className={`portal-msg-row${
                        c.id === activeId ? ' is-active' : ''
                      }`}
                      onClick={() => void openConversation(c.id)}
                    >
                      <span className="portal-msg-row-top">
                        <strong>
                          {c.clientName || c.clientEmail || 'Portal client'}
                        </strong>
                        {c.unreadFromClient > 0 ? (
                          <span className="actionable-count-badge has-items is-glowing">
                            {c.unreadFromClient}
                          </span>
                        ) : null}
                      </span>
                      <span className="portal-msg-preview">
                        {c.lastPreview || c.subject || 'No messages yet'}
                      </span>
                      <span className="portal-msg-meta">
                        {c.status === 'closed' ? 'Closed · ' : ''}
                        {formatWhen(c.lastMessageAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <div className="portal-msg-thread" aria-label="Thread">
            {!active ? (
              <p className="pending-portal-muted">
                Select a conversation to read and reply.
              </p>
            ) : (
              <>
                <header className="portal-msg-thread-head">
                  <div>
                    <h3>
                      {active.clientName ||
                        active.clientEmail ||
                        'Portal client'}
                    </h3>
                    <p>
                      {active.subject || 'Legacy K9 · meet & greet'}
                      {active.status === 'closed' ? ' · closed' : ''}
                    </p>
                  </div>
                </header>

                <div className="portal-msg-templates" role="group" aria-label="Screening templates">
                  {STAFF_MESSAGE_TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="mini-btn"
                      disabled={busy || active.status === 'closed'}
                      onClick={() => void applyTemplate(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <ul className="portal-msg-bubbles">
                  {messages.map((m) => (
                    <li
                      key={m.id}
                      className={`portal-msg-bubble is-${m.senderRole}`}
                    >
                      <span className="portal-msg-who">
                        {m.senderRole === 'staff' ? 'Legacy K9' : 'Client'}
                      </span>
                      <p>{m.body}</p>
                      <time dateTime={m.createdAt}>
                        {formatWhen(m.createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>

                {active.status === 'open' ? (
                  <form
                    className="portal-msg-compose"
                    onSubmit={(e) => void onSend(e)}
                  >
                    <label className="field">
                      <span className="sr-only">Message</span>
                      <textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        rows={3}
                        placeholder="Write a K9 message…"
                        maxLength={4000}
                        required
                      />
                    </label>
                    <button
                      type="submit"
                      className="mini-btn confirm-emphasis"
                      disabled={busy || !draft.trim()}
                    >
                      {busy ? 'Sending…' : 'Send'}
                    </button>
                  </form>
                ) : (
                  <p className="pending-portal-muted">
                    This thread is closed. Start from Pending again if you need
                    to reopen.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
