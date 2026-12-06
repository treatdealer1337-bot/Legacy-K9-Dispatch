import { useEffect, useState, type FormEvent } from 'react'
import { HelpTroubleControl } from './HelpTroubleControl'
import {
  INVITE_STORAGE_KEY,
  peekPortalInvite,
  readInviteFromLocation,
  redeemPortalInvite,
} from './portalInvites'
import { clientSupabase } from './supabase'

interface AuthScreenProps {
  onAuthed: () => void
}

type Mode = 'login' | 'invite' | 'magic'

function inviteReasonMessage(reason: string | undefined): string {
  switch (reason) {
    case 'redeemed':
      return 'That invite was already used. Ask Chase for a fresh K9 portal invite.'
    case 'expired':
      return 'That invite has expired. Ask Chase for a fresh K9 portal invite.'
    case 'unknown':
    case 'missing':
      return 'Enter a valid Legacy K9 invite code from Chase.'
    default:
      return 'That invite is not valid. Ask Chase for a K9 portal invite link.'
  }
}

export function AuthScreen({ onAuthed }: AuthScreenProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [showMore, setShowMore] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  useEffect(() => {
    const fromUrl = readInviteFromLocation()
    const stored =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(INVITE_STORAGE_KEY)?.trim() || ''
        : ''
    const code = fromUrl || stored
    if (!code) return
    setInviteCode(code)
    setMode('invite')
    setShowMore(true)
    setInfo('Invite detected — create your Legacy K9 portal login below.')
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    const trimmed = email.trim()
    const token = inviteCode.trim()
    try {
      if (mode === 'magic') {
        const { error: otpErr } = await clientSupabase.auth.signInWithOtp({
          email: trimmed,
          options: {
            emailRedirectTo: `${window.location.origin}/client.html`,
            // Existing invited accounts only — no open signup via magic link.
            shouldCreateUser: false,
          },
        })
        if (otpErr) throw otpErr
        setInfo('Check your email for a sign-in link. You can close this tab.')
        return
      }

      if (mode === 'invite') {
        if (!token) {
          throw new Error(
            'Legacy K9 portal is invite-only. Paste the invite code Chase sent you.',
          )
        }
        if (password.length < 8) {
          throw new Error('Use at least 8 characters for your password.')
        }

        const peek = await peekPortalInvite(token)
        if (!peek.valid) {
          throw new Error(inviteReasonMessage(peek.reason))
        }

        window.localStorage.setItem(INVITE_STORAGE_KEY, token)

        const { data: signData, error: signErr } =
          await clientSupabase.auth.signUp({
            email: trimmed,
            password,
          })
        if (signErr) throw signErr

        if (signData.session) {
          await redeemPortalInvite(token)
          window.localStorage.removeItem(INVITE_STORAGE_KEY)
          setInfo('Welcome to the Legacy K9 portal — you are signed in.')
          onAuthed()
          return
        }

        setInfo(
          'Account created. If email confirmation is on, check your inbox, then sign in. Your invite will finish applying after you sign in.',
        )
        setMode('login')
        setShowMore(false)
        return
      }

      const { error: loginErr } = await clientSupabase.auth.signInWithPassword({
        email: trimmed,
        password,
      })
      if (loginErr) throw loginErr

      const pending =
        token || window.localStorage.getItem(INVITE_STORAGE_KEY)?.trim() || ''
      if (pending) {
        try {
          await redeemPortalInvite(pending)
          window.localStorage.removeItem(INVITE_STORAGE_KEY)
        } catch {
          // Login still succeeds; ClientApp will prompt for invite if needed.
        }
      }
      onAuthed()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="portal-screen">
      <header className="portal-hero">
        <p className="brand-mark">Legacy K9 Handling</p>
        <h1>Client portal</h1>
        <p>Care for your pets — visits, photos, and booking in one place.</p>
        <p className="auth-pricing-link">
          <a href="/pricing.html">See services and pricing</a>
        </p>
      </header>

      <div className="portal-card">
        <h2 className="auth-mode-title">
          {mode === 'magic'
            ? 'Email link'
            : mode === 'invite'
              ? 'Join with invite'
              : 'Sign in'}
        </h2>

        {mode === 'login' ? (
          <p className="card-lead">
            New here? Legacy K9 portal access is invite-only — use the link or
            code Chase sends you.
          </p>
        ) : null}

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        {info ? <p className="flash">{info}</p> : null}

        <form onSubmit={(e) => void onSubmit(e)}>
          {mode === 'invite' ? (
            <label className="field">
              <span>Invite code</span>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                autoComplete="one-time-code"
                required
                spellCheck={false}
                placeholder="K9-…"
              />
            </label>
          ) : null}
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              inputMode="email"
            />
          </label>
          {mode !== 'magic' ? (
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === 'invite' ? 'new-password' : 'current-password'
                }
                required
                minLength={mode === 'invite' ? 8 : 1}
              />
            </label>
          ) : (
            <p className="card-lead">
              We’ll email you a link — for existing invited accounts only. No
              password needed for this device.
            </p>
          )}
          <div className="actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy
                ? 'Working…'
                : mode === 'magic'
                  ? 'Send link'
                  : mode === 'invite'
                    ? 'Join with invite'
                    : 'Sign in'}
            </button>
          </div>
        </form>

        <div className="auth-more">
          <button
            type="button"
            className="more-toggle"
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
          >
            <span>More ways to sign in</span>
            <em>{showMore ? 'Hide' : 'Show'}</em>
          </button>
          {showMore ? (
            <div className="auth-more-options" role="tablist">
              {(
                [
                  ['login', 'Sign in with password'],
                  ['invite', 'Join with invite'],
                  ['magic', 'Email link'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  className={mode === id ? 'active' : ''}
                  aria-selected={mode === id}
                  onClick={() => {
                    setMode(id)
                    setError(null)
                    setInfo(null)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <HelpTroubleControl
          placement="auth"
          signedIn={false}
          contactEmail={email}
          contextError={error}
        />
      </div>
    </section>
  )
}
