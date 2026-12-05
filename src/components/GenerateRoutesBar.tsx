import type { DayCoverage } from '../lib/dayCoverage'

interface GenerateRoutesBarProps {
  dayLabel: string
  coverage: DayCoverage
  claimedStops: number
  onGenerate: () => void
  lastMessage: string | null
}

/**
 * Explicit accept/lock — duo default: tap after grabs to optimize each
 * handler’s stop order (does not change Grab itself).
 */
export function GenerateRoutesBar({
  dayLabel,
  coverage,
  claimedStops,
  onGenerate,
  lastMessage,
}: GenerateRoutesBarProps) {
  const disabled = claimedStops === 0
  return (
    <div className="generate-routes-bar">
      <div>
        <p className="generate-routes-title">Generate routes</p>
        <p className="generate-routes-lead">
          Accept today’s grabs for {dayLabel}: reorder each handler’s stops
          within morning / afternoon / evening to cut extra driving. Routes
          start from Home and end with a return-home leg. Amy-style all-day
          stays stay pinned.
          {!coverage.fullySplit && coverage.total > 0
            ? ' You can generate with some walks still open.'
            : null}
        </p>
        {lastMessage ? (
          <p className="generate-routes-flash" role="status">
            {lastMessage}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        className="btn-primary"
        disabled={disabled}
        onClick={onGenerate}
      >
        Generate routes
      </button>
    </div>
  )
}
