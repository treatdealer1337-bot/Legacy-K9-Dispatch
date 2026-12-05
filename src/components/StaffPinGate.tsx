import { useState, type FormEvent, type ReactNode } from 'react'
import {
  isStaffUnlocked,
  markStaffUnlocked,
  verifyStaffPin,
} from '../lib/staffPin'

interface StaffPinGateProps {
  children: ReactNode
}

/**
 * Blocks staff board content until a PIN unlocks this browser session.
 * Modular: wrap the staff app root; client portal is unaffected.
 */
export function StaffPinGate({ children }: StaffPinGateProps) {
  const [unlocked, setUnlocked] = useState(() => isStaffUnlocked())
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
          Unlock the shared dispatch board. Content stays hidden until the PIN
          is accepted.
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
