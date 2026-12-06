import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  buildInviteSmsHref,
  createPortalInvite,
  listPortalInvites,
  staffInviteShareMessage,
  staffInviteShareUrl,
  type CreatedPortalInvite,
  type ListedPortalInvite,
} from '../lib/staffPortalInvites'
import { MoreSubHead } from './MorePanel'

interface PortalInvitesPanelProps {
  onBack: () => void
}

type CopiedKind = 'link' | 'message' | null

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
 * SMS uses the device Messages app (no Twilio wired yet).
 */
export function PortalInvitesPanel({ onBack }: PortalInvitesPanelProps) {
  const [label, setLabel] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<CreatedPortalInvite | null>(null)
  const [invites, setInvites] = useState<ListedPortalInvite[]>([])
  const [copied, setCopied] = useState<CopiedKind>(null)
  const [smsPhone, setSmsPhone] = useState('')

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
    setCopied(null)
    try {
      const next = await createPortalInvite({
        label: label.trim() || undefined,
        email: email.trim() || undefined,
        expiresDays: 14,
      })
      setCreated(next)
      setSmsPhone(phone.trim())
      setLabel('')
      setEmail('')
      setPhone('')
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

  async function copyText(kind: 'link' | 'message', path: string) {
    const text =
      kind === 'link'
        ? staffInviteShareUrl(path)
        : staffInviteShareMessage(path)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(kind)
    } catch {
      setError(`Copy failed — share this manually: ${text}`)
    }
  }

  function sendSms(path: string, to: string) {
    const href = buildInviteSmsHref(to, path)
    if (!href) {
      setError('Add a phone number to send the invite by SMS.')
      return
    }
    setError(null)
    window.location.href = href
  }

  const createdUrl = created ? staffInviteShareUrl(created.path) : ''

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
          <label className="field">
            <span>Phone for SMS (optional)</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 555-123-4567"
              inputMode="tel"
              autoComplete="tel"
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
              Invite link:{' '}
              <a href={createdUrl} target="_blank" rel="noreferrer">
                {createdUrl}
              </a>
            </p>
            <label className="field portal-invite-sms-field">
              <span>Send invite via SMS</span>
              <input
                type="tel"
                value={smsPhone}
                onChange={(e) => setSmsPhone(e.target.value)}
                placeholder="Client phone number"
                inputMode="tel"
                autoComplete="tel"
              />
            </label>
            <div className="actions portal-invite-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => void copyText('link', created.path)}
              >
                {copied === 'link' ? 'Link copied' : 'Copy invite link'}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => void copyText('message', created.path)}
              >
                {copied === 'message' ? 'Message copied' : 'Copy message + link'}
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={!smsPhone.trim()}
                onClick={() => sendSms(created.path, smsPhone)}
              >
                Text invite (SMS)
              </button>
            </div>
            <p className="muted-center">
              Copy the full URL, or paste-ready “fill out our forms” message, into
              any chat. Text invite opens Messages on this device with the link
              filled in (uses your phone plan — no Twilio wired yet).
            </p>
          </div>
        ) : null}

        <h3 className="portal-invites-list-title">Recent invites</h3>
        {invites.length === 0 ? (
          <p className="muted-center">No invites yet.</p>
        ) : (
          <ul className="portal-invites-list">
            {invites.map((inv) => {
              const url = staffInviteShareUrl(inv.path)
              return (
                <li key={inv.id}>
                  <div>
                    <strong>{inv.label || inv.token}</strong>
                    <span>
                      {inv.redeemedAt
                        ? `Used ${formatWhen(inv.redeemedAt)}`
                        : `Open · expires ${formatWhen(inv.expiresAt)}`}
                    </span>
                    {inv.email ? <span>Locked to {inv.email}</span> : null}
                    {!inv.redeemedAt ? (
                      <a
                        className="portal-invite-list-url"
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {url}
                      </a>
                    ) : null}
                  </div>
                  {!inv.redeemedAt ? (
                    <div className="portal-invite-list-actions">
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => void copyText('link', inv.path)}
                      >
                        Copy link
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => void copyText('message', inv.path)}
                      >
                        Copy message
                      </button>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
