import { useEffect, useId, useRef } from 'react'
import type { DayId, Household, Visit } from '../types'
import { DAYS, STATUS_LABELS, TIME_WINDOWS } from '../utils'

export interface ActionableItemsControlProps {
  items: Visit[]
  households: Record<string, Household>
  open: boolean
  onToggle: () => void
  onClose: () => void
  onSelect: (visit: Visit) => void
  onApprove: (id: string) => void
}

function dayLabel(day: DayId): string {
  return DAYS.find((d) => d.id === day)?.label ?? day
}

function windowLabel(visit: Visit): string {
  return (
    TIME_WINDOWS.find((w) => w.id === visit.timeWindow)?.label ??
    visit.timeWindow
  )
}

export function ActionableItemsControl({
  items,
  households,
  open,
  onToggle,
  onClose,
  onSelect,
  onApprove,
}: ActionableItemsControlProps) {
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const count = items.length

  useEffect(() => {
    if (!open) return

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }

    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) onClose()
    }

    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [open, onClose])

  return (
    <div className="actionable-items" ref={rootRef}>
      <button
        type="button"
        className={`day-tab actionable-tab${open ? ' active' : ''}`}
        aria-pressed={open}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <span className="actionable-label">Actionable Items</span>
        {count > 0 ? (
          <span
            className={`actionable-badge${count >= 5 ? ' urgent' : ''}`}
            aria-label={`${count} pending approval`}
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          className="actionable-panel"
          role="region"
          aria-label="Pending approval items"
        >
          <div className="actionable-panel-head">
            <strong>Pending approval</strong>
            <span>{count} open</span>
          </div>
          <p className="actionable-panel-lead">
            Legacy K9 visits waiting for dispatch confirm before they count as
            approved on the board.
          </p>
          {count === 0 ? (
            <p className="empty actionable-empty">
              No pending approvals. New voice/manual adds and client requests
              land here until confirmed.
            </p>
          ) : (
            <ul className="actionable-list">
              {items.map((visit) => {
                const household = households[visit.householdId]
                const name = household?.name ?? visit.householdId
                return (
                  <li key={visit.id} className="actionable-row">
                    <button
                      type="button"
                      className="actionable-row-main"
                      onClick={() => onSelect(visit)}
                    >
                      <span className="actionable-row-name">{name}</span>
                      <span className="actionable-row-meta">
                        W{visit.weekNumber} · {dayLabel(visit.day)} ·{' '}
                        {visit.hardTime ?? windowLabel(visit)}
                      </span>
                      <span
                        className={`status-pill status-${visit.status} actionable-status`}
                      >
                        {STATUS_LABELS[visit.status]}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="mini-btn confirm-emphasis"
                      onClick={() => onApprove(visit.id)}
                    >
                      Approve
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
