interface SchedulePendingStripProps {
  pendingCount: number
  urgency: 'urgent' | 'soon' | null
  onOpenPending: () => void
}

/**
 * Compact actionable hint on Schedule — full list lives under More → Pending.
 */
export function SchedulePendingStrip({
  pendingCount,
  urgency,
  onOpenPending,
}: SchedulePendingStripProps) {
  if (pendingCount <= 0) return null

  return (
    <button
      type="button"
      className="schedule-pending-strip has-pending"
      onClick={onOpenPending}
    >
      <span>
        <span className="actionable-count-badge has-items is-glowing">
          {pendingCount}
        </span>{' '}
        <strong>pending</strong>
        {' · '}
        Confirm or reject in Pending
      </span>
      <span className="schedule-pending-meta">
        {urgency ? (
          <span className={`actionable-urgency-pill is-${urgency}`}>
            {urgency === 'urgent' ? 'Now' : 'Soon'}
          </span>
        ) : null}
        <span className="more-row-chevron" aria-hidden="true">
          ›
        </span>
      </span>
    </button>
  )
}
