import {
  EARNINGS_PERIODS,
  formatMoneyExact,
  formatPerHour,
  type EarningsPeriod,
  type PeriodTotals,
  computeHourlyTrend,
} from '../../lib/earnings'
import type { OverheadExpense } from '../../lib/overhead'
import { formatDuration } from '../../utils'
import { EarningsHourlyTrend } from './EarningsHourlyTrend'
import { EarningsOverheadSection } from './EarningsOverheadSection'

interface EarningsMoreDetailsProps {
  period: EarningsPeriod
  onPeriodChange: (period: EarningsPeriod) => void
  totals: PeriodTotals
  trend: ReturnType<typeof computeHourlyTrend>
  expenses: OverheadExpense[]
  onExpensesChange: (next: OverheadExpense[]) => void
}

/**
 * Advanced earnings: other periods, $/hr + trend, overhead CRUD.
 * Kept modular so the primary panel stays week gross/net + bookings.
 */
export function EarningsMoreDetails({
  period,
  onPeriodChange,
  totals,
  trend,
  expenses,
  onExpensesChange,
}: EarningsMoreDetailsProps) {
  return (
    <div className="earnings-more-body" aria-label="More earnings details">
      <div className="earnings-section">
        <h3>Period</h3>
        <p className="earnings-section-lead">
          Week is the default. Day, month, quarter, and year stay here.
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
              onClick={() => onPeriodChange(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="earnings-headline earnings-headline-advanced" aria-live="polite">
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
          <p className="earnings-stat-label">Overhead</p>
          <p className="earnings-stat-value">
            {formatMoneyExact(totals.overhead)}
          </p>
          <p className="earnings-stat-sub">
            {formatDuration(totals.billableMin)} billable
          </p>
        </div>
      </div>

      <EarningsHourlyTrend points={trend} />

      <EarningsOverheadSection
        expenses={expenses}
        onChange={onExpensesChange}
      />
    </div>
  )
}
