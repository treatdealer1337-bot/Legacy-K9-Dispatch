import { useState } from 'react'
import type { ActionableItem, ActionableUrgency } from '../lib/actionableItems'
import { urgencyLabel } from '../lib/actionableItems'

interface ActionableItemsPanelProps {
  items: ActionableItem[]
  pendingCount: number
  onOpenItem: (item: ActionableItem) => void
  /** Portal booking rows open a full client detail view (checklist + data). */
  onOpenPortalDetail: (item: ActionableItem) => void
  onConfirm: (item: ActionableItem) => void
  onReject: (item: ActionableItem) => void
  busyId?: string | null
}

export function ActionableItemsPanel({
  items,
  pendingCount,
  onOpenItem,
  onOpenPortalDetail,
  onConfirm,
  onReject,
  busyId = null,
}: ActionableItemsPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)

  function handleOpen(item: ActionableItem) {
    if (item.kind === 'portal_booking') {
      onOpenPortalDetail(item)
      onOpenItem(item)
      return
    }
    setSelectedId((prev) => (prev === item.id ? null : item.id))
    onOpenItem(item)
  }

  return (
    <section className="actionable-panel" aria-label="Pending K9 items">
      <p className="directory-lead">
        Visits waiting for Confirm and client portal booking requests. Tap a
        portal client name for the full K9 detail checklist; tap a visit row to
        Confirm or Reject.
      </p>

      <div className="actionable-summary" aria-live="polite">
        <span
          className={`actionable-count-chip${pendingCount > 0 ? ' has-items' : ''}`}
        >
          {pendingCount} pending
        </span>
        {pendingCount > 0 && items.some((i) => i.urgency === 'urgent') ? (
          <span className="actionable-urgency-pill is-urgent">
            Time-sensitive
          </span>
        ) : pendingCount > 0 && items.some((i) => i.urgency === 'soon') ? (
          <span className="actionable-urgency-pill is-soon">Soon</span>
        ) : null}
      </div>

      {pendingCount === 0 ? (
        <p className="actionable-empty-note" role="status">
          No pending K9 work right now. New dispatch visits that need Confirm
          and portal booking requests will show up here with a count badge.
        </p>
      ) : (
        <ul className="actionable-list">
          {items.map((item) => {
            const open = selectedId === item.id
            const busy = busyId === item.id
            return (
              <li
                key={item.id}
                className={`actionable-row${open ? ' is-open' : ''}`}
              >
                <button
                  type="button"
                  className={`actionable-card${open ? ' is-open' : ''}`}
                  onClick={() => handleOpen(item)}
                  aria-expanded={item.kind === 'visit' ? open : undefined}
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
                    <span className="actionable-open-hint">
                      {item.kind === 'visit'
                        ? open
                          ? 'On schedule'
                          : 'Tap to act'
                        : 'Tap for K9 detail'}
                    </span>
                  </div>
                  {item.notes ? (
                    <p className="actionable-source">{item.notes}</p>
                  ) : null}
                </button>

                {open && item.kind === 'visit' ? (
                  <div className="actionable-actions" role="group" aria-label="Pending actions">
                    <button
                      type="button"
                      className="mini-btn confirm-emphasis actionable-approve"
                      disabled={busy}
                      onClick={() => onConfirm(item)}
                    >
                      {busy ? 'Working…' : 'Confirm visit'}
                    </button>
                    <button
                      type="button"
                      className="mini-btn danger actionable-reject"
                      disabled={busy}
                      onClick={() => onReject(item)}
                    >
                      Reject visit
                    </button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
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
