import { useMemo, useState } from 'react'
import { CURRENT_WEEK } from '../data/weeks'
import {
  buildWeeklyTaxExportDraft,
  downloadWeeklyTaxCsv,
  evaluateTaxExportGate,
  incompleteRateCard,
  WEEKLY_TAX_CSV_HEADERS,
} from '../lib/taxExport'
import type { Household, Visit } from '../types'

interface WeeklyTaxExportPanelProps {
  visits: Visit[]
  directory: Household[]
  /** Active dispatch week — export preview follows the board week. */
  weekNumber?: number
}

/**
 * Tax export shell (LH-13). Kept separate from the earnings dashboard.
 * CSV stays gated until Chase’s custom rate spreadsheet is wired.
 */
export function WeeklyTaxExportPanel({
  visits,
  directory,
  weekNumber = CURRENT_WEEK,
}: WeeklyTaxExportPanelProps) {
  const [selectedWeek, setSelectedWeek] = useState(weekNumber)
  const [flash, setFlash] = useState<string | null>(null)

  const householdNameById = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h.name])),
    [directory],
  )

  const gate = useMemo(() => evaluateTaxExportGate(incompleteRateCard), [])

  const draft = useMemo(
    () =>
      buildWeeklyTaxExportDraft({
        weekNumber: selectedWeek,
        visits,
        householdNameById,
        rates: incompleteRateCard,
      }),
    [selectedWeek, visits, householdNameById],
  )

  function onExport() {
    setFlash(null)
    try {
      downloadWeeklyTaxCsv({
        weekNumber: selectedWeek,
        visits,
        householdNameById,
        rates: incompleteRateCard,
      })
      setFlash('Downloaded weekly tax CSV.')
    } catch (err) {
      setFlash(err instanceof Error ? err.message : 'Export blocked')
    }
  }

  return (
    <section className="tax-export-panel" aria-label="Weekly tax export">
      <header className="tax-export-head">
        <div>
          <h2>Weekly tax export</h2>
          <p>
            Separate from the earnings dashboard. Columns are fixed; dollar
            fill waits on Chase’s custom rate spreadsheet — no standard
            pricing and no invented tax rates.
          </p>
        </div>
        <label className="tax-export-week">
          Week
          <input
            type="number"
            min={1}
            max={53}
            value={selectedWeek}
            onChange={(e) =>
              setSelectedWeek(
                Math.max(1, Math.min(53, Number(e.target.value) || 1)),
              )
            }
          />
        </label>
      </header>

      <p
        className={`earnings-flag${gate.ready ? ' is-ok' : ''}`}
        role="status"
      >
        {gate.message}
      </p>

      <div className="tax-export-meta">
        <p>
          <strong>Week {draft.weekNumber}</strong>
          <span>
            {draft.weekStart} → {draft.weekEnd}
          </span>
        </p>
        <p>
          {draft.sourceVisits.length} visit
          {draft.sourceVisits.length === 1 ? '' : 's'} · {draft.lines.length}{' '}
          export line
          {draft.lines.length === 1 ? '' : 's'}
        </p>
      </div>

      <div className="tax-export-actions">
        <button
          type="button"
          className="mini-btn confirm-emphasis"
          disabled={!gate.ready}
          title={
            gate.ready
              ? 'Download weekly tax CSV'
              : 'Blocked until custom rates are complete'
          }
          onClick={onExport}
        >
          Download CSV
        </button>
        {!gate.ready ? (
          <span className="tax-export-gated-hint">
            Export gated · rates spreadsheet pending
          </span>
        ) : null}
      </div>
      {flash ? (
        <p className="tax-export-flash" role="status">
          {flash}
        </p>
      ) : null}

      <div className="earnings-section">
        <h3>CSV columns (contract)</h3>
        <p className="earnings-section-lead">
          Stable headers for the future file. Gross stays empty until the rate
          card seam is complete.
        </p>
        <ul className="tax-export-headers">
          {WEEKLY_TAX_CSV_HEADERS.map((h) => (
            <li key={h}>
              <code>{h}</code>
            </li>
          ))}
        </ul>
      </div>

      <div className="earnings-section">
        <h3>Preview · household × service</h3>
        <p className="earnings-section-lead">
          Structural preview only. Gross shows as pending — amounts will fill
          from the rate card, not from invented defaults.
        </p>
        {draft.lines.length === 0 ? (
          <p className="empty">No visits in this week to export.</p>
        ) : (
          <ul className="earnings-booking-list">
            {draft.lines.map((line) => (
              <li
                key={`${line.householdId}-${line.serviceId}`}
                className="earnings-booking-row"
              >
                <div>
                  <strong>{line.householdName}</strong>
                  <span>
                    {line.serviceLabel} · {line.visitCount} visit
                    {line.visitCount === 1 ? '' : 's'}
                  </span>
                </div>
                <em className="tax-export-pending">Pending rates</em>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
