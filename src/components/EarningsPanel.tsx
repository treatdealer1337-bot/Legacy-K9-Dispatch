import { useMemo, useState, type FormEvent } from 'react'
import { directoryRateCardStats } from '../lib/clientRates'
import {
  EARNINGS_PERIODS,
  RATE_PLACEHOLDER,
  computeHourlyTrend,
  computePeriodTotals,
  formatBookingPrice,
  formatMoneyExact,
  formatPerHour,
  serviceLabelForVisit,
  type EarningsPeriod,
  visitDateKey,
} from '../lib/earnings'
import {
  OVERHEAD_CATEGORY_LABELS,
  compressReceipt,
  createOverheadExpense,
  deleteOverheadExpense,
  loadOverheadExpenses,
  upsertOverheadExpense,
  type OverheadCategory,
  type OverheadExpense,
  type OverheadKind,
  type OverheadRecurrence,
} from '../lib/overhead'
import type { Household, Visit } from '../types'
import { formatDuration } from '../utils'

interface EarningsPanelProps {
  visits: Visit[]
  directory: Household[]
}

const CATEGORIES = Object.keys(
  OVERHEAD_CATEGORY_LABELS,
) as OverheadCategory[]

export function EarningsPanel({ visits, directory }: EarningsPanelProps) {
  const [period, setPeriod] = useState<EarningsPeriod>('week')
  const [expenses, setExpenses] = useState<OverheadExpense[]>(() =>
    loadOverheadExpenses(),
  )
  const [showAdd, setShowAdd] = useState(false)

  const byId = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h])),
    [directory],
  )

  const totals = useMemo(
    () => computePeriodTotals(visits, expenses, period),
    [visits, expenses, period],
  )
  const trend = useMemo(
    () => computeHourlyTrend(visits, expenses, period),
    [visits, expenses, period],
  )

  const rateCardStats = useMemo(
    () => directoryRateCardStats(directory),
    [directory],
  )
  const missingRates = rateCardStats.clientsMissingDefault
  const incompleteCards = rateCardStats.clientsIncompleteCard
  const tbdBookings = useMemo(
    () =>
      visits.filter(
        (v) => v.status !== 'canceled' && v.priceStatus !== 'set',
      ).length,
    [visits],
  )

  function refreshExpenses(next: OverheadExpense[]) {
    setExpenses(next)
  }

  return (
    <section className="earnings-panel" aria-label="Handler earnings">
      <p className="directory-lead">
        Handler earnings use the same service IDs as the portal pricing guide
        (`short_visit`, `walk`, `extended`, `pet_sit`, `house_sit`, add-ons).
        Rates stay custom — Directory holds a modular per-client rate card
        (empty / {RATE_PLACEHOLDER} until Chase’s spreadsheet). Bookings inherit
        set lines only; gross ignores TBD. Weekly tax CSV lives on the Tax
        export tab — gated until the full card is filled.
      </p>

      <div
        className="earnings-period-tabs"
        role="tablist"
        aria-label="Earnings period"
      >
        {EARNINGS_PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={period === p.id}
            className={`day-tab${period === p.id ? ' active' : ''}`}
            onClick={() => setPeriod(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <p className="earnings-range-label">{totals.range.label}</p>

      <div className="earnings-headline" aria-live="polite">
        <div className="earnings-stat is-hero">
          <p className="earnings-stat-label">Net $/hr</p>
          <p className="earnings-stat-value">
            {formatPerHour(totals.netPerHour)}
          </p>
          <p className="earnings-stat-sub">
            Gross {formatPerHour(totals.grossPerHour)}
            {totals.driveMinTracked > 0
              ? ' · includes tracked drive time'
              : ' · walk/visit time'}
          </p>
        </div>
        <div className="earnings-stat">
          <p className="earnings-stat-label">Gross</p>
          <p className="earnings-stat-value">
            {formatMoneyExact(totals.gross)}
          </p>
          <p className="earnings-stat-sub">
            {totals.visitCount} booking
            {totals.visitCount === 1 ? '' : 's'} charged
          </p>
        </div>
        <div className="earnings-stat">
          <p className="earnings-stat-label">Overhead</p>
          <p className="earnings-stat-value">
            {formatMoneyExact(totals.overhead)}
          </p>
          <p className="earnings-stat-sub">Same period</p>
        </div>
        <div className="earnings-stat">
          <p className="earnings-stat-label">Net</p>
          <p className="earnings-stat-value is-net">
            {formatMoneyExact(totals.net)}
          </p>
          <p className="earnings-stat-sub">
            {formatDuration(totals.billableMin)} billable
          </p>
        </div>
      </div>

      <div className="earnings-trend" aria-label="Earnings per hour trend">
        <h3>$/hr trend</h3>
        <SimpleTrend points={trend} />
      </div>

      <div className="earnings-section">
        <div className="earnings-section-head">
          <h3>Overhead</h3>
          <button
            type="button"
            className="mini-btn confirm-emphasis"
            onClick={() => setShowAdd((o) => !o)}
          >
            {showAdd ? 'Close' : 'Add expense'}
          </button>
        </div>
        <p className="earnings-section-lead">
          Fuel, supplies, insurance, subscriptions — one-time or recurring.
          Optional receipt stays on this device.
        </p>
        {showAdd ? (
          <OverheadForm
            onCancel={() => setShowAdd(false)}
            onSave={(expense) => {
              refreshExpenses(upsertOverheadExpense(expense, expenses))
              setShowAdd(false)
            }}
          />
        ) : null}
        {expenses.length === 0 ? (
          <p className="empty">No overhead logged yet.</p>
        ) : (
          <ul className="overhead-list">
            {expenses.map((expense) => (
              <li key={expense.id} className="overhead-card">
                <div className="overhead-top">
                  <div>
                    <h4>{expense.label}</h4>
                    <p className="overhead-meta">
                      {OVERHEAD_CATEGORY_LABELS[expense.category]} ·{' '}
                      {expense.kind === 'recurring'
                        ? `Recurring ${expense.recurrence ?? 'monthly'}`
                        : 'One-time'}{' '}
                      · {expense.date}
                    </p>
                  </div>
                  <strong>{formatMoneyExact(expense.amount)}</strong>
                </div>
                {expense.notes ? (
                  <p className="overhead-notes">{expense.notes}</p>
                ) : null}
                {expense.receiptDataUrl ? (
                  <a
                    className="overhead-receipt"
                    href={expense.receiptDataUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View receipt
                  </a>
                ) : null}
                <button
                  type="button"
                  className="mini-btn danger"
                  onClick={() =>
                    refreshExpenses(deleteOverheadExpense(expense.id, expenses))
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="earnings-section">
        <h3>Bookings with set rates in period</h3>
        <p className="earnings-section-lead">
          Only overrides you save count here. Unset bookings stay{' '}
          {RATE_PLACEHOLDER} on Calendar / My schedule and are excluded from
          gross until set. Complimentary is $0 after save.
        </p>
        {totals.chargedVisits.length === 0 ? (
          <p className="empty">
            No handler-set booking rates in this period
            {tbdBookings > 0
              ? ` · ${tbdBookings} still ${RATE_PLACEHOLDER}`
              : ''}
            .
          </p>
        ) : (
          <ul className="earnings-booking-list">
            {[...totals.chargedVisits]
              .sort((a, b) =>
                visitDateKey(a).localeCompare(visitDateKey(b)),
              )
              .map((visit) => {
                const hh = byId[visit.householdId]
                return (
                  <li key={visit.id} className="earnings-booking-row">
                    <div>
                      <strong>{hh?.name ?? visit.householdId}</strong>
                      <span>
                        {visitDateKey(visit)} · {visit.timeWindow} ·{' '}
                        {serviceLabelForVisit(visit)}
                      </span>
                    </div>
                    <em>{formatBookingPrice(visit)}</em>
                  </li>
                )
              })}
          </ul>
        )}
      </div>

      {missingRates > 0 || incompleteCards > 0 || tbdBookings > 0 ? (
        <p className="earnings-flag" role="status">
          {tbdBookings > 0
            ? `${tbdBookings} booking${tbdBookings === 1 ? '' : 's'} still ${RATE_PLACEHOLDER}. `
            : ''}
          {missingRates > 0
            ? `${missingRates} client${missingRates === 1 ? '' : 's'} still need a default-service rate. `
            : ''}
          {incompleteCards > 0
            ? `${incompleteCards} rate card${incompleteCards === 1 ? '' : 's'} still have TBD service lines. `
            : ''}
          Open Tax export for the weekly CSV shell — still gated until Chase’s
          spreadsheet fills the modular cards (no hardcoded rates).
        </p>
      ) : (
        <p className="earnings-flag is-ok" role="status">
          Directory rate cards are complete — Tax export CSV still waits on
          Chase confirming spreadsheet amounts before dollars fill in.
        </p>
      )}
    </section>
  )
}

function SimpleTrend({
  points,
}: {
  points: ReturnType<typeof computeHourlyTrend>
}) {
  const values = points.map((p) => p.netPerHour ?? 0)
  const max = Math.max(...values, 1)
  return (
    <ul className="earnings-trend-bars">
      {points.map((p) => {
        const value = p.netPerHour
        const height =
          value == null || value <= 0
            ? 4
            : Math.max(8, Math.round((value / max) * 72))
        return (
          <li key={p.key} title={formatPerHour(p.netPerHour)}>
            <span
              className="earnings-trend-bar"
              style={{ height }}
              aria-hidden="true"
            />
            <span className="earnings-trend-label">{p.label}</span>
            <span className="earnings-trend-value">
              {value == null ? '—' : `$${Math.round(value)}`}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function OverheadForm({
  onSave,
  onCancel,
}: {
  onSave: (expense: OverheadExpense) => void
  onCancel: () => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<OverheadCategory>('fuel')
  const [amount, setAmount] = useState('')
  const [kind, setKind] = useState<OverheadKind>('one_time')
  const [recurrence, setRecurrence] =
    useState<OverheadRecurrence>('monthly')
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onReceipt(file: File | null) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const dataUrl = await compressReceipt(file)
      setReceiptDataUrl(dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read receipt')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = Math.max(0, Number.parseFloat(amount) || 0)
    if (!label.trim()) {
      setError('Add a short label')
      return
    }
    onSave(
      createOverheadExpense({
        label: label.trim(),
        category,
        amount: parsed,
        kind,
        date,
        recurrence: kind === 'recurring' ? recurrence : undefined,
        receiptDataUrl,
        notes: notes.trim() || undefined,
      }),
    )
  }

  return (
    <form className="overhead-form" onSubmit={submit}>
      <label>
        Label
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Gas · week fill-up"
          required
        />
      </label>
      <label>
        Category
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as OverheadCategory)}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {OVERHEAD_CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Amount
        <input
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </label>
      <label>
        Type
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as OverheadKind)}
        >
          <option value="one_time">One-time</option>
          <option value="recurring">Recurring</option>
        </select>
      </label>
      {kind === 'recurring' ? (
        <label>
          Repeats
          <select
            value={recurrence}
            onChange={(e) =>
              setRecurrence(e.target.value as OverheadRecurrence)
            }
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </label>
      ) : null}
      <label>
        {kind === 'recurring' ? 'Starts' : 'Date'}
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </label>
      <label>
        Notes
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional"
        />
      </label>
      <label className="overhead-receipt-upload">
        Receipt (optional)
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => void onReceipt(e.target.files?.[0] ?? null)}
        />
      </label>
      {receiptDataUrl ? (
        <p className="overhead-meta">Receipt attached</p>
      ) : null}
      {error ? (
        <p className="flag flag-warn" role="alert">
          {error}
        </p>
      ) : null}
      <div className="price-override-actions">
        <button type="submit" className="mini-btn confirm-emphasis" disabled={busy}>
          Save expense
        </button>
        <button type="button" className="mini-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
