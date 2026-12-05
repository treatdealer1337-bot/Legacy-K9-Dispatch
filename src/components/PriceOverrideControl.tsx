import { useEffect, useState, type FormEvent } from 'react'
import {
  RATE_PLACEHOLDER,
  formatCharge,
} from '../lib/earnings'

interface PriceOverrideControlProps {
  /** Stored amount (may be a seed hint before status is set). */
  amount: number | undefined
  /** `tbd` until a handler saves — UI shows Custom · TBD. */
  status?: 'tbd' | 'set'
  /** Compact pill for visit cards vs directory block. */
  compact?: boolean
  label?: string
  /** Called with the handler-entered amount (0 = complimentary). Marks set. */
  onSave: (amount: number) => void
  /** Optional: also update client typical rate from a booking edit. */
  onSaveAsClientRate?: (amount: number) => void
}

/**
 * Handler price override — custom rates only (no standard rate card).
 * Unset → Custom · TBD. 0 after save → complimentary.
 */
export function PriceOverrideControl({
  amount,
  status = 'tbd',
  compact = false,
  label = 'Price',
  onSave,
  onSaveAsClientRate,
}: PriceOverrideControlProps) {
  const set = status === 'set'
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(
    amount != null && amount > 0 ? String(amount) : '',
  )
  const [complimentary, setComplimentary] = useState(set && amount === 0)
  const [applyClient, setApplyClient] = useState(false)

  useEffect(() => {
    if (!open) {
      setDraft(amount != null && (set || amount > 0) ? String(amount) : '')
      setComplimentary(set && amount === 0)
      setApplyClient(false)
    }
  }, [amount, open, set])

  function submit(e: FormEvent) {
    e.preventDefault()
    e.stopPropagation()
    const next = complimentary
      ? 0
      : Math.max(0, Number.parseFloat(draft) || 0)
    onSave(next)
    if (applyClient && onSaveAsClientRate) onSaveAsClientRate(next)
    setOpen(false)
  }

  const display = set ? formatCharge(amount ?? 0) : RATE_PLACEHOLDER

  if (!open) {
    return (
      <button
        type="button"
        className={`price-chip${compact ? ' is-compact' : ''}${set && amount === 0 ? ' is-comp' : ''}${!set ? ' is-unset' : ''}`}
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
        title="Override custom rate for this booking or client"
      >
        <span className="price-chip-label">{label}</span>
        <strong>{display}</strong>
      </button>
    )
  }

  return (
    <form
      className={`price-override${compact ? ' is-compact' : ''}`}
      onSubmit={submit}
      onClick={(e) => e.stopPropagation()}
    >
      <p className="price-override-title">{label} override</p>
      <div className="price-override-row">
        <label className="price-override-amount">
          <span className="sr-only">Amount</span>
          <span aria-hidden="true">$</span>
          <input
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            disabled={complimentary}
            value={complimentary ? '0' : draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Custom"
          />
        </label>
        <label className="price-override-comp">
          <input
            type="checkbox"
            checked={complimentary}
            onChange={(e) => setComplimentary(e.target.checked)}
          />
          Complimentary
        </label>
      </div>
      {onSaveAsClientRate ? (
        <label className="price-override-comp">
          <input
            type="checkbox"
            checked={applyClient}
            onChange={(e) => setApplyClient(e.target.checked)}
          />
          Also set as this client’s typical rate
        </label>
      ) : null}
      <p className="price-override-hint">
        Shared portal service IDs · rates stay custom — {RATE_PLACEHOLDER} until
        you save. Handler amount drives earnings.
      </p>
      <div className="price-override-actions">
        <button type="submit" className="mini-btn confirm-emphasis">
          Save rate
        </button>
        <button
          type="button"
          className="mini-btn"
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
