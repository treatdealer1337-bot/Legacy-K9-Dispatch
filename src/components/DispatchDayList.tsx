import { useMemo } from 'react'
import { usePressHoldReorder } from '../hooks/usePressHoldReorder'
import {
  applyDispatchReorder,
  type ManualRescheduleResult,
} from '../lib/manualReschedule'
import type { Household, LogisticsFlag, Partner, Visit } from '../types'
import { VisitCard } from './VisitCard'

interface DispatchDayListProps {
  dayLabel: string
  dayVisits: Visit[]
  directory: Household[]
  unseenIds: Set<string>
  onStatus: (id: string, status: Visit['status']) => void
  onConfirmVisit: (id: string) => void
  onClaim: (id: string, partner: Partner) => void
  onClaimBoth: (id: string) => void
  onCancel: (id: string) => void
  onUncancel: (id: string) => void
  onDelete: (id: string) => void
  onPriceChange: (id: string, price: number) => void
  onClientRateChange: (householdId: string, price: number) => void
  onManualReschedule: (result: ManualRescheduleResult) => void
  checkFlags: (visit: Visit) => LogisticsFlag[]
  rescheduleFlash?: string | null
}

export function DispatchDayList({
  dayLabel,
  dayVisits,
  directory,
  unseenIds,
  onStatus,
  onConfirmVisit,
  onClaim,
  onClaimBoth,
  onCancel,
  onUncancel,
  onDelete,
  onPriceChange,
  onClientRateChange,
  onManualReschedule,
  checkFlags,
  rescheduleFlash,
}: DispatchDayListProps) {
  const byId = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h])),
    [directory],
  )
  const active = useMemo(
    () => dayVisits.filter((v) => v.status !== 'canceled'),
    [dayVisits],
  )
  // Include canceled in the visual list, but only active rows are reorderable
  const itemIds = useMemo(() => dayVisits.map((v) => v.id), [dayVisits])

  const reorder = usePressHoldReorder({
    itemIds,
    disabled: active.length < 2,
    onReorder: (fromIndex, toIndex) => {
      const fromVisit = dayVisits[fromIndex]
      const toVisit = dayVisits[toIndex]
      if (!fromVisit || fromVisit.status === 'canceled') return
      if (!toVisit || toVisit.status === 'canceled') return

      // Map visual indices → active-only indices for applyDispatchReorder
      const activeFrom = active.findIndex((v) => v.id === fromVisit.id)
      const activeTo = active.findIndex((v) => v.id === toVisit.id)
      if (activeFrom < 0 || activeTo < 0) return

      const result = applyDispatchReorder({
        dayVisits,
        fromIndex: activeFrom,
        toIndex: activeTo,
        directory,
      })
      if (result) onManualReschedule(result)
    },
  })

  return (
    <>
      {rescheduleFlash ? (
        <p className="reschedule-flash" role="status">
          {rescheduleFlash}
        </p>
      ) : null}
      {reorder.draggingId || reorder.armed ? (
        <p className="reschedule-hint is-live" aria-live="polite">
          {reorder.draggingId
            ? 'Drag to a new time or position — release to save'
            : 'Hold a moment longer…'}
        </p>
      ) : dayVisits.length > 1 ? (
        <p className="reschedule-hint">
          Press and hold a walk on the board, then drag to a new spot. Crossing
          morning / afternoon / evening adopts that window (warn-only).
        </p>
      ) : null}

      <main
        className={`job-list ${reorder.listClassName}`}
        aria-label={`${dayLabel} visits — press and hold to reschedule`}
      >
        {dayVisits.length === 0 ? (
          <p className="empty">
            No visits for {dayLabel}. Tap + to add one.
          </p>
        ) : (
          dayVisits.map((visit, index) => {
            const household = byId[visit.householdId]
            if (!household) return null
            const flags = checkFlags(visit)
            const canDrag = visit.status !== 'canceled'
            return (
              <div
                key={visit.id}
                className={canDrag ? undefined : 'press-hold-item is-locked'}
                {...(canDrag ? reorder.getItemProps(visit.id, index) : {})}
              >
                <VisitCard
                  visit={visit}
                  household={household}
                  flags={flags}
                  isNew={unseenIds.has(visit.id)}
                  onStatus={onStatus}
                  onConfirmVisit={onConfirmVisit}
                  onClaim={onClaim}
                  onClaimBoth={onClaimBoth}
                  onCancel={onCancel}
                  onUncancel={onUncancel}
                  onDelete={onDelete}
                  onPriceChange={onPriceChange}
                  onClientRateChange={onClientRateChange}
                />
              </div>
            )
          })
        )}
      </main>
    </>
  )
}
