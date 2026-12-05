import {
  computeHourlyTrend,
  formatPerHour,
} from '../../lib/earnings'

interface EarningsHourlyTrendProps {
  points: ReturnType<typeof computeHourlyTrend>
}

/** Mini $/hr chart — advanced detail, not the primary earnings surface. */
export function EarningsHourlyTrend({ points }: EarningsHourlyTrendProps) {
  const values = points.map((p) => p.netPerHour ?? 0)
  const max = Math.max(...values, 1)
  return (
    <div className="earnings-trend" aria-label="Earnings per hour trend">
      <h3>$/hr trend</h3>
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
    </div>
  )
}
