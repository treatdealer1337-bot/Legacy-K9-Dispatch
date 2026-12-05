import type { ActionableItem, ActionableUrgency } from '../lib/actionableItems'
import { urgencyLabel } from '../lib/actionableItems'

interface ActionableItemsPanelProps {
  items: ActionableItem[]
  usingPlaceholders: boolean
  pendingCount: number
  onOpenItem: (item: ActionableItem) => void
  onApprove: (visitId: string) => void
}

export function ActionableItemsPanel({
  items,
  usingPlaceholders,
  pendingCount,
  onOpenItem,
  onApprove,
}: ActionableItemsPanelProps) {
  return (
    <section className="actionable-panel" aria-label="Actionable items">
      <p className="directory-lead">
        Pending unapproved K9 dispatch work — visits that still need Confirm,
        plus future portal requests once wired.
      </p>

      <div className="actionable-summary" aria-live="polite">
        <span className="actionable-count-chip">
          {usingPlaceholders ? 0 : pendingCount} pending
        </span>
        {!usingPlaceholders && items.some((i) => i.urgency === 'urgent') ? (
          <span className="actionable-urgency-pill is-urgent">
            Time-sensitive
          </span>
        ) : !usingPlaceholders && items.some((i) => i.urgency === 'soon') ? (
          <span className="actionable-urgency-pill is-soon">Soon</span>
        ) : null}
      </div>

      {usingPlaceholders ? (
        <p className="actionable-placeholder-note" role="note">
          No pending unapproved visits on the shared board right now. Showing
          placeholder rows so the Actionable Items shape is clear. Real feed
          today: dispatch <code>visits</code> with status{' '}
          <code>pending</code> / <code>requested</code>. Still needed: portal
          bookings (<code>portal_bookings.status = requested</code>) and
          completed walk/sitting intakes awaiting staff approval.
        </p>
      ) : null}

      <ul className="actionable-list">
        {items.map((item) => (
          <li
            key={item.id}
            className={`actionable-row${item.placeholder ? ' is-placeholder' : ''}`}
          >
            <button
              type="button"
              className={`actionable-card${item.placeholder ? ' is-placeholder' : ''}`}
              onClick={() => onOpenItem(item)}
              disabled={item.placeholder}
            >
              <div className="actionable-card-top">
                <h3>{item.title}</h3>
                <UrgencyPill urgency={item.urgency} />
              </div>
              <p className="actionable-subtitle">{item.subtitle}</p>
              <div className="actionable-meta">
                <span className="status-pill status-pending">
                  {item.statusLabel}
                </span>
                {item.placeholder ? (
                  <span className="actionable-placeholder-tag">
                    Placeholder
                  </span>
                ) : (
                  <span className="actionable-open-hint">Open on calendar</span>
                )}
              </div>
              {item.sourceNote ? (
                <p className="actionable-source">{item.sourceNote}</p>
              ) : null}
            </button>
            {!item.placeholder && item.visitId ? (
              <button
                type="button"
                className="mini-btn confirm-emphasis actionable-approve"
                onClick={() => onApprove(item.visitId!)}
              >
                Approve
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

function UrgencyPill({ urgency }: { urgency: ActionableUrgency }) {
  return (
    <span
      className={`actionable-urgency-pill is-${urgency}`}
      aria-label={urgencyLabel(urgency)}
    >
      {urgencyLabel(urgency)}
    </span>
  )
}
