import { CURRENT_WEEK, weekLabel } from '../data/weeks'

interface WeekNavProps {
  activeWeek: number
  onLastWeek: () => void
  onCurrentWeek: () => void
  onNextWeek: () => void
}

export function WeekNav({
  activeWeek,
  onLastWeek,
  onCurrentWeek,
  onNextWeek,
}: WeekNavProps) {
  const isCurrent = activeWeek === CURRENT_WEEK

  return (
    <section className="week-nav" aria-label="Week navigation">
      <div className="week-current">
        <span className="week-current-label">Showing</span>
        <strong>{weekLabel(activeWeek)}</strong>
        {isCurrent ? <span className="week-live-pill">This week</span> : null}
      </div>

      <div className="week-nav-actions" role="group" aria-label="Shift week">
        <button type="button" className="btn-ghost week-shift" onClick={onLastWeek}>
          Last week
        </button>
        <button
          type="button"
          className={`week-shift week-current-btn${isCurrent ? ' active' : ''}`}
          aria-pressed={isCurrent}
          onClick={onCurrentWeek}
        >
          Current week
        </button>
        <button type="button" className="btn-ghost week-shift" onClick={onNextWeek}>
          Next week
        </button>
      </div>
    </section>
  )
}
