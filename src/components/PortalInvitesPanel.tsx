import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  createPortalInvite,
  listPortalInvites,
  staffInviteShareUrl,
  type CreatedPortalInvite,
  type ListedPortalInvite,
} from '../lib/staffPortalInvites'
import { MoreSubHead } from './MorePanel'

interface PortalInvitesPanelProps {
  onBack: () => void
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '—'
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
 * Staff-only: mint one-time Legacy K9 portal invite links after PIN claim.
 */
export function PortalInvitesPanel({ onBack }: PortalInvitesPanelProps) {
  const [label, setLabel] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<CreatedPortalInvite | null>(null)
  const [invites, setInvites] = useState<ListedPortalInvite[]>([])
  const [copied, setCopied] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const rows = await listPortalInvites(20)
      setInvites(rows)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load invites — confirm staff PIN / portal access.',
      )
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setCopied(false)
    try {
      const next = await createPortalInvite({
        label: label.trim() || undefined,
        email: email.trim() || undefined,
        expiresDays: 14,
      })
      setCreated(next)
      setLabel('')
      setEmail('')
      await refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create invite. Unlock staff PIN first.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function copyLink(path: string) {
    const url = staffInviteShareUrl(path)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setError(`Copy failed — share this link manually: ${url}`)
    }
  }

  return (
    <section className="more-destination" aria-label="Portal invites">
      <MoreSubHead title="Portal invites" onBack={onBack}>
        <p>
          Issue a one-time Legacy K9 client portal link. No open signup — clients
          need this invite before they can join or book.
        </p>
      </MoreSubHead>

      <div className="portal-invites-panel">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}

        <form className="portal-invites-form" onSubmit={(e) => void onCreate(e)}>
          <label className="field">
            <span>Who is this for? (optional)</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Alex Rivera"
            />
          </label>
          <label className="field">
            <span>Lock to email (optional)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@example.com"
              inputMode="email"
            />
          </label>
          <div className="actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Creating…' : 'Create invite link'}
            </button>
          </div>
        </form>

        {created ? (
          <div className="portal-invite-result" role="status">
            <p>
              Invite ready{created.label ? ` for ${created.label}` : ''}. Expires{' '}
              {formatWhen(created.expiresAt)}.
            </p>
            <p className="portal-invite-code">
              Code: <code>{created.token}</code>
            </p>
            <p className="portal-invite-url">
              <code>{staffInviteShareUrl(created.path)}</code>
            </p>
            <div className="actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => void copyLink(created.path)}
              >
                {copied ? 'Copied' : 'Copy invite link'}
              </button>
            </div>
            <p className="muted-center">
              Text or SMS that link to the client. It opens Join with invite on
              the portal.
            </p>
          </div>
        ) : null}

        <h3 className="portal-invites-list-title">Recent invites</h3>
        {invites.length === 0 ? (
          <p className="muted-center">No invites yet.</p>
        ) : (
          <ul className="portal-invites-list">
            {invites.map((inv) => (
              <li key={inv.id}>
                <div>
                  <strong>{inv.label || inv.token}</strong>
                  <span>
                    {inv.redeemedAt
                      ? `Used ${formatWhen(inv.redeemedAt)}`
                      : `Open · expires ${formatWhen(inv.expiresAt)}`}
                  </span>
                  {inv.email ? <span>Locked to {inv.email}</span> : null}
                </div>
                {!inv.redeemedAt ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => void copyLink(inv.path)}
                  >
                    Copy link
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
