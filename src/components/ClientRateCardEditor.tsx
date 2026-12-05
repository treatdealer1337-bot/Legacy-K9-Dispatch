import { useState } from 'react'
import type { PortalServiceId } from '../client/services'
import { RATE_PLACEHOLDER, rateCardEditorRows } from '../lib/clientRates'
import type { Household } from '../types'
import { PriceOverrideControl } from './PriceOverrideControl'

interface ClientRateCardEditorProps {
  household: Household
  /** Save one service line (amount 0 = complimentary). Marks status set. */
  onSaveLine: (serviceId: PortalServiceId, amount: number) => void
}

/**
 * Directory shell for per-client visit rates.
 * Shows the full catalog scaffold as Custom · TBD — no hardcoded dollars.
 * Spreadsheet amounts land here later without reworking the layout.
 */
export function ClientRateCardEditor({
  household,
  onSaveLine,
}: ClientRateCardEditorProps) {
  const rows = rateCardEditorRows(household)
  const setCount = rows.filter((r) => r.line.status === 'set').length
  const [open, setOpen] = useState(setCount > 0)

  return (
    <div className="rate-card">
      <button
        type="button"
        className="rate-card-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="rate-card-toggle-label">Visit rates</span>
        <strong>
          {setCount === 0
            ? RATE_PLACEHOLDER
            : `${setCount}/${rows.length} set`}
        </strong>
        <span className="rate-card-chevron" aria-hidden="true">
          {open ? '▾' : '▸'}
        </span>
      </button>

      {open ? (
        <div className="rate-card-body">
          <p className="rate-card-lead">
            Custom per client — empty until Chase’s rate spreadsheet. No
            standard pricing. Save a line when you have it; earnings inherit
            set amounts only.
          </p>
          <ul className="rate-card-list">
            {rows.map((row) => (
              <li key={row.serviceId} className="rate-card-row">
                <div className="rate-card-row-meta">
                  <span className="rate-card-service">{row.label}</span>
                  <span className="rate-card-id">{row.serviceId}</span>
                </div>
                <PriceOverrideControl
                  compact
                  label="Rate"
                  amount={
                    row.line.status === 'set'
                      ? (row.line.amount ?? 0)
                      : undefined
                  }
                  status={row.line.status}
                  onSave={(amount) => onSaveLine(row.serviceId, amount)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
