import { useState, type FormEvent } from 'react'
import {
  INVITE_STORAGE_KEY,
  peekPortalInvite,
  redeemPortalInvite,
} from './portalInvites'

interface InviteGateScreenProps {
  email?: string | null
  onRedeemed: () => void
  onSignOut: () => void
}

function inviteReasonMessage(reason: string | undefined): string {
  switch (reason) {
    case 'redeemed':
      return 'That invite was already used. Ask Chase for a fresh K9 portal invite.'
    case 'expired':
      return 'That invite has expired. Ask Chase for a fresh K9 portal invite.'
    default:
      return 'That invite is not valid. Ask Chase for a K9 portal invite link.'
  }
}

/**
 * Signed-in auth user without a redeemed Legacy K9 invite cannot onboard/book.
 */
export function InviteGateScreen({
  email,
  onRedeemed,
  onSignOut,
}: InviteGateScreenProps) {
  const [code, setCode] = useState(() => {
    if (typeof window === 'undefined') return ''
    return window.localStorage.getItem(INVITE_STORAGE_KEY)?.trim() || ''
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const token = code.trim()
    try {
      if (!token) {
        throw new Error(
          'Paste the invite code from the link Chase sent you.',
        )
      }
      const peek = await peekPortalInvite(token)
      if (!peek.valid) {
        throw new Error(inviteReasonMessage(peek.reason))
      }
      await redeemPortalInvite(token)
      window.localStorage.removeItem(INVITE_STORAGE_KEY)
      onRedeemed()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply invite')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="portal-screen">
      <header className="portal-hero compact">
        <p className="brand-mark">Legacy K9 Handling</p>
        <h1>Invite required</h1>
        <p>
          The client portal is invite-only. Enter the code Chase sent you to
          continue{email ? ` as ${email}` : ''}.
        </p>
      </header>
      <div className="portal-card">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <form onSubmit={(e) => void onSubmit(e)}>
          <label className="field">
            <span>Invite code</span>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="one-time-code"
              required
              spellCheck={false}
              placeholder="K9-…"
            />
          </label>
          <div className="actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Checking…' : 'Apply invite'}
            </button>
            <button type="button" className="btn-ghost" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
