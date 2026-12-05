import { CURRENT_WEEK, getTodayDay } from '../data/weeks'
import type { DayId, Household, Visit } from '../types'
import { DAYS } from '../utils'

/** Urgency for time-sensitive badge / pill coloring */
export type ActionableUrgency = 'urgent' | 'soon' | 'normal'

export interface ActionableItem {
  id: string
  /** Visit id when sourced from dispatch board; null for placeholders */
  visitId: string | null
  title: string
  subtitle: string
  statusLabel: string
  weekNumber: number
  day: DayId
  timeWindow: string
  urgency: ActionableUrgency
  /** True when this row is illustrative scaffolding, not live board data */
  placeholder?: boolean
  sourceNote?: string
}

const DAY_ORDER: Record<DayId, number> = {
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
  sun: 6,
}

function dayLabel(day: DayId): string {
  return DAYS.find((d) => d.id === day)?.label ?? day
}

export function isPendingUnapproved(visit: Visit): boolean {
  return visit.status === 'pending' || visit.status === 'requested'
}

export function urgencyForVisit(visit: Visit): ActionableUrgency {
  if (visit.weekNumber < CURRENT_WEEK) return 'urgent'
  if (visit.weekNumber > CURRENT_WEEK) return 'soon'
  const today = DAY_ORDER[getTodayDay()]
  const day = DAY_ORDER[visit.day]
  if (day <= today) return 'urgent'
  if (day === today + 1) return 'soon'
  return 'normal'
}

export function urgencyLabel(urgency: ActionableUrgency): string {
  switch (urgency) {
    case 'urgent':
      return 'Needs now'
    case 'soon':
      return 'Soon'
    default:
      return 'Queued'
  }
}

function toItem(
  visit: Visit,
  householdName: string,
): ActionableItem {
  return {
    id: visit.id,
    visitId: visit.id,
    title: householdName,
    subtitle: `W${visit.weekNumber} · ${dayLabel(visit.day)} · ${visit.timeWindow}${
      visit.hardTime ? ` · ${visit.hardTime}` : ''
    }`,
    statusLabel: visit.status === 'requested' ? 'Requested' : 'Pending confirm',
    weekNumber: visit.weekNumber,
    day: visit.day,
    timeWindow: visit.timeWindow,
    urgency: urgencyForVisit(visit),
  }
}

/**
 * Pending / unapproved work from the shared dispatch board.
 * Source today: visits with status `pending` or `requested` (voice/manual adds
 * that still need Confirm visit).
 */
export function collectActionableItems(
  visits: Visit[],
  directoryById: Record<string, Household>,
): ActionableItem[] {
  return visits
    .filter(isPendingUnapproved)
    .map((v) =>
      toItem(v, directoryById[v.householdId]?.name ?? v.householdId),
    )
    .sort((a, b) => {
      const u = urgencyRank(a.urgency) - urgencyRank(b.urgency)
      if (u !== 0) return u
      if (a.weekNumber !== b.weekNumber) return a.weekNumber - b.weekNumber
      return DAY_ORDER[a.day] - DAY_ORDER[b.day]
    })
}

function urgencyRank(u: ActionableUrgency): number {
  if (u === 'urgent') return 0
  if (u === 'soon') return 1
  return 2
}

/**
 * Shown when the live board has no pending/requested visits yet.
 * Documents the shape and the real sources that should feed this queue.
 */
export function placeholderActionableItems(): ActionableItem[] {
  return [
    {
      id: 'placeholder-dispatch-confirm',
      visitId: null,
      title: 'Dispatch visit awaiting confirm',
      subtitle: 'W47 · Fri · afternoon',
      statusLabel: 'Pending confirm',
      weekNumber: CURRENT_WEEK,
      day: getTodayDay(),
      timeWindow: 'afternoon',
      urgency: 'urgent',
      placeholder: true,
      sourceNote:
        'Live source: shared `visits` rows with status pending/requested (voice or + add).',
    },
    {
      id: 'placeholder-portal-booking',
      visitId: null,
      title: 'Client portal booking request',
      subtitle: 'Portal · walk / sit request',
      statusLabel: 'Unapproved',
      weekNumber: CURRENT_WEEK,
      day: getTodayDay(),
      timeWindow: 'morning',
      urgency: 'soon',
      placeholder: true,
      sourceNote:
        'Needed: staff feed of `portal_bookings` where status = requested (not wired into dispatch yet).',
    },
    {
      id: 'placeholder-portal-intake',
      visitId: null,
      title: 'K9 portal intake for review',
      subtitle: 'Walk temperament / sitting dates',
      statusLabel: 'Review',
      weekNumber: CURRENT_WEEK,
      day: getTodayDay(),
      timeWindow: 'evening',
      urgency: 'normal',
      placeholder: true,
      sourceNote:
        'Needed: staff queue over `portal_walk_intakes` / `portal_sitting_intakes` completed_at set, not yet staff-approved.',
    },
  ]
}

export function resolveActionableList(
  visits: Visit[],
  directoryById: Record<string, Household>,
): { items: ActionableItem[]; usingPlaceholders: boolean } {
  const live = collectActionableItems(visits, directoryById)
  if (live.length > 0) return { items: live, usingPlaceholders: false }
  return { items: placeholderActionableItems(), usingPlaceholders: true }
}
