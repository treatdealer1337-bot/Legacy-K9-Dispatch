import type { DayCoverage } from '../lib/dayCoverage'

interface GenerateRoutesBarProps {
  dayLabel: string
  coverage: DayCoverage
  claimedStops: number
  busy?: boolean
  onGenerate: () => void
  lastMessage: string | null
}

/**
 * Explicit accept/lock — duo default: tap after grabs to optimize each
 * handler’s stop order from real road drive times (does not change Grab).
 */
export function GenerateRoutesBar({
  dayLabel,
  coverage,
  claimedStops,
  busy = false,
  onGenerate,
  lastMessage,
}: GenerateRoutesBarProps) {
  const disabled = claimedStops === 0 || busy
  return (
    <div className="generate-routes-bar">
      <div>
        <p className="generate-routes-title">Generate routes</p>
        <p className="generate-routes-lead">
          Accept today’s grabs for {dayLabel}: reorder each handler’s stops
          within morning / afternoon / evening using real road drive times
          (Google Maps when keyed, otherwise the road network). Starts from
          Home on Granada Way. Amy-style all-day stays stay pinned.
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
        {busy ? 'Building…' : 'Generate routes'}
      </button>
    </div>
  )
}
