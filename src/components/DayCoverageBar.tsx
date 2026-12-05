import type { DayCoverage } from '../lib/dayCoverage'
import { UNASSIGNED_WALK_REMINDER } from '../lib/dayCoverage'

interface DayCoverageBarProps {
  dayLabel: string
  coverage: DayCoverage
}

/**
 * Planning-board only: running visit count + split confirmation.
 * Does not change grab / claim controls.
 */
export function DayCoverageBar({ dayLabel, coverage }: DayCoverageBarProps) {
  if (coverage.total === 0) {
    return (
      <div className="day-coverage" aria-live="polite">
        <p className="day-coverage-summary">
          <strong>{dayLabel}</strong> · no visits on the board yet
        </p>
      </div>
    )
  }

  return (
    <div className="day-coverage" aria-live="polite">
      <p className="day-coverage-summary">
        <strong>{dayLabel}</strong>
        {' · '}
        {coverage.total} walk{coverage.total === 1 ? '' : 's'} on the board
        {' · '}
        {coverage.assigned} grabbed
        {' · '}
        Chase {coverage.chase} · Christina {coverage.christina}
      </p>
      {coverage.fullySplit ? (
        <p className="day-coverage-ok">
          Schedule is fully split — every walk has someone on it.
        </p>
      ) : (
        <p className="day-coverage-warn" role="status">
          {coverage.unassigned} still open · {UNASSIGNED_WALK_REMINDER}
        </p>
      )}
    </div>
  )
}
