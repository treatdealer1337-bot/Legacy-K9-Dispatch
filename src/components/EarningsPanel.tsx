import { useMemo, useState } from 'react'
import { directoryRateCardStats } from '../lib/clientRates'
import {
  RATE_PLACEHOLDER,
  computeHourlyTrend,
  computePeriodTotals,
  formatBookingPrice,
  formatMoneyExact,
  serviceLabelForVisit,
  type EarningsPeriod,
  visitDateKey,
} from '../lib/earnings'
import {
  loadOverheadExpenses,
  type OverheadExpense,
} from '../lib/overhead'
import type { Household, Visit } from '../types'
import { EarningsMoreDetails } from './earnings/EarningsMoreDetails'

interface EarningsPanelProps {
  visits: Visit[]
  directory: Household[]
}

/**
 * Simple earnings surface (audit #25–28): week gross/net + set bookings.
 * Periods beyond week, overhead CRUD, and $/hr trend live behind More.
 */
export function EarningsPanel({ visits, directory }: EarningsPanelProps) {
  const [period, setPeriod] = useState<EarningsPeriod>('week')
  const [expenses, setExpenses] = useState<OverheadExpense[]>(() =>
    loadOverheadExpenses(),
  )
  const [showMore, setShowMore] = useState(false)

  const byId = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h])),
    [directory],
  )

  const totals = useMemo(
    () => computePeriodTotals(visits, expenses, period),
    [visits, expenses, period],
  )
  const trend = useMemo(
    () =>
      showMore
        ? computeHourlyTrend(visits, expenses, period)
        : [],
    [visits, expenses, period, showMore],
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

  return (
    <section className="earnings-panel" aria-label="Handler earnings">
      <p className="directory-lead">
        Simple earnings for handler-set booking rates plus income foundation
        history. Default view is this week’s gross and net. Other periods,
        overhead, and $/hr live under More. Rates stay custom —{' '}
        {RATE_PLACEHOLDER} until set.
      </p>

      <p className="earnings-range-label">{totals.range.label}</p>

      <div className="earnings-headline" aria-live="polite">
        <div className="earnings-stat is-hero">
          <p className="earnings-stat-label">Gross</p>
          <p className="earnings-stat-value">
            {formatMoneyExact(totals.gross)}
          </p>
          <p className="earnings-stat-sub">
            {totals.visitCount} booking
            {totals.visitCount === 1 ? '' : 's'} with set rates
          </p>
        </div>
        <div className="earnings-stat">
          <p className="earnings-stat-label">Net</p>
          <p className="earnings-stat-value is-net">
            {formatMoneyExact(totals.net)}
          </p>
          <p className="earnings-stat-sub">
            {totals.overhead > 0
              ? `After overhead (${formatMoneyExact(totals.overhead)})`
              : 'Same as gross until overhead is logged in More'}
          </p>
        </div>
      </div>

      <div className="earnings-section">
        <h3>Bookings with set rates</h3>
        <p className="earnings-section-lead">
          Handler overrides and income CSV rows with set amounts count here.
          Unset bookings stay {RATE_PLACEHOLDER} and are excluded from gross.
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
          Tax export stays gated until Chase’s spreadsheet fills the cards.
        </p>
      ) : (
        <p className="earnings-flag is-ok" role="status">
          Directory rate cards are complete — Tax export still waits on Chase
          confirming spreadsheet amounts.
        </p>
      )}

      <div className="earnings-more">
        <button
          type="button"
          className="mini-btn earnings-more-toggle"
          aria-expanded={showMore}
          aria-controls="earnings-more-panel"
          onClick={() => setShowMore((o) => !o)}
        >
          {showMore ? 'Hide More' : 'More'}
        </button>
        {showMore ? (
          <div id="earnings-more-panel">
            <EarningsMoreDetails
              period={period}
              onPeriodChange={setPeriod}
              totals={totals}
              trend={trend}
              expenses={expenses}
              onExpensesChange={setExpenses}
            />
          </div>
        ) : null}
      </div>
    </section>
  )
}
