import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  listMyPortalConversations,
  listMyPortalMessages,
  markMyConversationRead,
  sendClientPortalMessage,
  type ClientConversationSummary,
  type ClientPortalMessage,
} from './portalMessaging'

interface MessagesScreenProps {
  onBack: () => void
  onUnreadChange?: (count: number) => void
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
 * Portal client inbox — messages from Legacy K9 / Chase without a personal phone.
 */
export function MessagesScreen({
  onBack,
  onUnreadChange,
}: MessagesScreenProps) {
  const [conversations, setConversations] = useState<
    ClientConversationSummary[]
  >([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ClientPortalMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const rows = await listMyPortalConversations()
    setConversations(rows)
    const unread = rows.reduce((sum, r) => sum + r.unreadFromStaff, 0)
    onUnreadChange?.(unread)
    return rows
  }, [onUnreadChange])

  const openThread = useCallback(
    async (id: string) => {
      setActiveId(id)
      setError(null)
      try {
        const msgs = await listMyPortalMessages(id)
        setMessages(msgs)
        await markMyConversationRead(id)
        const rows = await refresh()
        const still = rows.find((r) => r.id === id)
        if (still) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === id ? { ...c, unreadFromStaff: 0 } : c,
            ),
          )
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not load messages',
        )
      }
    },
    [refresh],
  )

  useEffect(() => {
    let cancelled = false
    async function boot() {
      setLoading(true)
      try {
        const rows = await refresh()
        if (cancelled) return
        if (rows[0]) await openThread(rows[0].id)
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Messages are not available yet. Staff may still need to apply the K9 messaging update.',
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
  }, [refresh, openThread])

  const active = conversations.find((c) => c.id === activeId) ?? null

  async function onSend(e: FormEvent) {
    e.preventDefault()
    if (!activeId || !draft.trim()) return
    setBusy(true)
    setError(null)
    try {
      const msg = await sendClientPortalMessage(activeId, draft)
      setMessages((prev) => [...prev, msg])
      setDraft('')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reply')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="portal-screen portal-messages-screen" aria-label="Messages from Legacy K9">
      <header className="portal-hero compact">
        <button type="button" className="btn-ghost tiny" onClick={onBack}>
          ← Home
        </button>
        <p className="brand-mark">Legacy K9 Handling</p>
        <h1>Messages</h1>
        <p>Chat with Legacy K9 about your request — no personal phone needed.</p>
      </header>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="portal-card soft">
          <p className="muted-center">Loading messages…</p>
        </div>
      ) : conversations.length === 0 ? (
        <div className="portal-card">
          <h2>No messages yet</h2>
          <p className="card-lead">
            When Legacy K9 reaches out about your portal request, it will show
            up here with an unread badge on Home.
          </p>
        </div>
      ) : (
        <div className="portal-card portal-messages-card">
          {conversations.length > 1 ? (
            <ul className="portal-msg-client-list" aria-label="Conversations">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`portal-msg-client-row${
                      c.id === activeId ? ' is-active' : ''
                    }`}
                    onClick={() => void openThread(c.id)}
                  >
                    <strong>{c.subject || 'Legacy K9'}</strong>
                    {c.unreadFromStaff > 0 ? (
                      <span className="portal-unread-badge" aria-label={`${c.unreadFromStaff} unread`}>
                        {c.unreadFromStaff}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {active ? (
            <>
              <p className="card-lead">
                {active.subject || 'Legacy K9 · meet & greet'}
                {active.status === 'closed' ? ' · closed' : ''}
              </p>
              <ul className="portal-msg-bubbles client">
                {messages.map((m) => (
                  <li
                    key={m.id}
                    className={`portal-msg-bubble is-${m.senderRole}`}
                  >
                    <span className="portal-msg-who">
                      {m.senderRole === 'staff' ? 'Legacy K9' : 'You'}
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
                    <span>Reply</span>
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={3}
                      placeholder="Write your reply…"
                      maxLength={4000}
                      required
                    />
                  </label>
                  <div className="actions">
                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={busy || !draft.trim()}
                    >
                      {busy ? 'Sending…' : 'Send reply'}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="card-lead">This conversation is closed.</p>
              )}
            </>
          ) : null}
        </div>
      )}
    </section>
  )
}
