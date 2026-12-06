import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  clearStaffUnlock,
  getStaffUnlockExpiresAt,
  isStaffUnlocked,
  markStaffUnlocked,
  verifyStaffPin,
} from '../lib/staffPin'

interface StaffPinGateProps {
  children: ReactNode
}

/**
 * Blocks K9 staff board content until a PIN unlocks this device for 30 minutes.
 * Modular: wrap the staff app root; client portal is unaffected.
 */
export function StaffPinGate({ children }: StaffPinGateProps) {
  const [unlocked, setUnlocked] = useState(() => isStaffUnlocked())
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!unlocked) return

    const expiresAt = getStaffUnlockExpiresAt()
    if (expiresAt === null) {
      setUnlocked(false)
      return
    }

    const remainingMs = Math.max(0, expiresAt - Date.now())
    const timer = window.setTimeout(() => {
      clearStaffUnlock()
      setUnlocked(false)
      setPin('')
      setError(null)
    }, remainingMs)

    return () => window.clearTimeout(timer)
  }, [unlocked])

  if (unlocked) return children

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await verifyStaffPin(pin)
      if (!result.ok) {
        setError(result.message ?? 'Incorrect PIN.')
        return
      }
      markStaffUnlocked()
      setUnlocked(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify PIN.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app staff-pin-gate">
      <header className="app-header">
        <div>
          <p className="eyebrow">Staff only</p>
          <h1>Legacy K9 Handling Dispatch</h1>
        </div>
      </header>

      <section className="staff-pin-card" aria-labelledby="staff-pin-title">
        <h2 id="staff-pin-title">Enter staff PIN</h2>
        <p className="staff-pin-copy">
          Unlock the shared K9 dispatch board. Stays open on this device for 30
          minutes, then asks for the PIN again.
        </p>

        {error ? (
          <p className="banner-block" role="alert">
            {error}
          </p>
        ) : null}

        <form className="staff-pin-form" onSubmit={(e) => void onSubmit(e)}>
          <label className="staff-pin-field">
            <span>PIN</span>
            <input
              type="password"
              name="staff-pin"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={pin}
              disabled={busy}
              onChange={(e) => setPin(e.target.value)}
              aria-required="true"
            />
          </label>
          <button type="submit" className="staff-pin-submit" disabled={busy}>
            {busy ? 'Checking…' : 'Unlock'}
          </button>
        </form>
      </section>
    </div>
  )
}
