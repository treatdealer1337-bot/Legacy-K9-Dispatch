import { useState, type FormEvent } from 'react'
import { HelpTroubleControl } from './HelpTroubleControl'
import { clientSupabase } from './supabase'

interface AuthScreenProps {
  onAuthed: () => void
}

type Mode = 'login' | 'signup' | 'magic'

export function AuthScreen({ onAuthed }: AuthScreenProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [showMore, setShowMore] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    const trimmed = email.trim()
    try {
      if (mode === 'magic') {
        const { error: otpErr } = await clientSupabase.auth.signInWithOtp({
          email: trimmed,
          options: {
            emailRedirectTo: `${window.location.origin}/client.html`,
          },
        })
        if (otpErr) throw otpErr
        setInfo('Check your email for a sign-in link. You can close this tab.')
        return
      }

      if (mode === 'signup') {
        if (password.length < 8) {
          throw new Error('Use at least 8 characters for your password.')
        }
        const { error: signErr } = await clientSupabase.auth.signUp({
          email: trimmed,
          password,
        })
        if (signErr) throw signErr
        setInfo(
          'Account created. If email confirmation is on, check your inbox — then sign in.',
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
            : mode === 'signup'
              ? 'Create account'
              : 'Sign in'}
        </h2>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        {info ? <p className="flash">{info}</p> : null}

        <form onSubmit={(e) => void onSubmit(e)}>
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
                  mode === 'signup' ? 'new-password' : 'current-password'
                }
                required
                minLength={mode === 'signup' ? 8 : 1}
              />
            </label>
          ) : (
            <p className="card-lead">
              We’ll email you a link — no password needed for this device.
            </p>
          )}
          <div className="actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy
                ? 'Working…'
                : mode === 'magic'
                  ? 'Send link'
                  : mode === 'signup'
                    ? 'Create account'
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
                  ['signup', 'Create account'],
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
