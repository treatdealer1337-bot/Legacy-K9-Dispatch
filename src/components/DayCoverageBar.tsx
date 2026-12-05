import type { DayCoverage } from '../lib/dayCoverage'
import { UNASSIGNED_WALK_REMINDER } from '../lib/dayCoverage'

interface DayCoverageBarProps {
  dayLabel: string
  coverage: DayCoverage
}

/**
 * One-line day header for the planning board (Simplify #4).
 */
export function DayCoverageBar({ dayLabel, coverage }: DayCoverageBarProps) {
  if (coverage.total === 0) {
    return (
      <p className="day-coverage-line" aria-live="polite">
        <strong>{dayLabel}</strong> · no visits yet
      </p>
    )
  }

  const openBit =
    coverage.unassigned > 0
      ? `${coverage.unassigned} open · ${UNASSIGNED_WALK_REMINDER}`
      : 'fully covered'

  return (
    <p className="day-coverage-line" aria-live="polite">
      <strong>{dayLabel}</strong>
      {' · '}
      {coverage.assigned}/{coverage.total} grabbed
      {' · '}
      Chase {coverage.chase} · Christina {coverage.christina}
      {' · '}
      <span className={coverage.unassigned > 0 ? 'is-warn' : 'is-ok'}>
        {openBit}
      </span>
    </p>
  )
}
