import { useMemo, useState } from 'react'
import { CURRENT_WEEK } from '../data/weeks'
import {
  buildWeeklyTaxExportDraft,
  downloadWeeklyTaxCsv,
  evaluateTaxExportGate,
  incompleteRateCard,
  WEEKLY_TAX_CSV_HEADERS,
  type RateCardLookup,
} from '../lib/taxExport'
import { formatMoneyExact } from '../lib/earnings'
import type { Household, Visit } from '../types'

interface WeeklyTaxExportPanelProps {
  visits: Visit[]
  directory: Household[]
  /** Active dispatch week — export preview follows the board week. */
  weekNumber?: number
  /** Income-foundation rate card when loaded; else incomplete stub. */
  rateCard?: RateCardLookup
  /** Foundation history projected as charged visits (LH-37). */
  incomeHistoryVisits?: Visit[]
}

/**
 * Tax export shell (LH-13 / LH-37). Kept separate from the earnings dashboard.
 * CSV unlocks once custom rates from the income foundation are complete.
 */
export function WeeklyTaxExportPanel({
  visits,
  directory,
  weekNumber = CURRENT_WEEK,
  rateCard = incompleteRateCard,
  incomeHistoryVisits = [],
}: WeeklyTaxExportPanelProps) {
  const [selectedWeek, setSelectedWeek] = useState(weekNumber)
  const [flash, setFlash] = useState<string | null>(null)

  const householdNameById = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h.name])),
    [directory],
  )

  const exportVisits = useMemo(() => {
    // Prefer live board rows; append foundation history for weeks not on the board.
    const boardIds = new Set(visits.map((v) => v.id))
    const extra = incomeHistoryVisits.filter((v) => !boardIds.has(v.id))
    return [...visits, ...extra]
  }, [visits, incomeHistoryVisits])

  const gate = useMemo(() => evaluateTaxExportGate(rateCard), [rateCard])

  const draft = useMemo(
    () =>
      buildWeeklyTaxExportDraft({
        weekNumber: selectedWeek,
        visits: exportVisits,
        householdNameById,
        rates: rateCard,
      }),
    [selectedWeek, exportVisits, householdNameById, rateCard],
  )

  function onExport() {
    setFlash(null)
    try {
      downloadWeeklyTaxCsv({
        weekNumber: selectedWeek,
        visits: exportVisits,
        householdNameById,
        rates: rateCard,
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
            fill uses Chase’s custom rates from the income foundation — no
            standard pricing and no invented tax rates.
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
            Export gated · custom rates incomplete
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
          Stable headers. Gross fills from the income-foundation rate card
          when the export gate is open.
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
          Includes board visits plus income foundation history for this week.
          Gross stays pending until rates are complete.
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
                {line.gross == null ? (
                  <em className="tax-export-pending">Pending rates</em>
                ) : (
                  <em>{formatMoneyExact(line.gross)}</em>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
