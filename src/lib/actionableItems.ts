import { CURRENT_WEEK, getTodayDay } from '../data/weeks'
import type { DayId, Household, Visit } from '../types'
import { DAYS } from '../utils'
import type { StaffPortalBooking } from './portalBookings'

/** Urgency for time-sensitive badge / pill coloring */
export type ActionableUrgency = 'urgent' | 'soon' | 'normal'

export type ActionableKind = 'visit' | 'portal_booking'

export interface ActionableItem {
  id: string
  kind: ActionableKind
  /** Visit id when sourced from dispatch board */
  visitId: string | null
  /** Portal booking id when sourced from client portal requests */
  bookingId: string | null
  /** Portal auth user id when sourced from a booking request */
  clientUserId: string | null
  title: string
  subtitle: string
  statusLabel: string
  weekNumber: number
  day: DayId
  timeWindow: string
  urgency: ActionableUrgency
  notes?: string | null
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

function toVisitItem(visit: Visit, householdName: string): ActionableItem {
  return {
    id: `visit:${visit.id}`,
    kind: 'visit',
    visitId: visit.id,
    bookingId: null,
    clientUserId: null,
    title: householdName,
    subtitle: `W${visit.weekNumber} · ${dayLabel(visit.day)} · ${visit.timeWindow}${
      visit.hardTime ? ` · ${visit.hardTime}` : ''
    }`,
    statusLabel: visit.status === 'requested' ? 'Requested' : 'Pending confirm',
    weekNumber: visit.weekNumber,
    day: visit.day,
    timeWindow: visit.timeWindow,
    urgency: urgencyForVisit(visit),
    notes: visit.notes,
  }
}

function parseBookingDay(isoDate: string | null): DayId {
  if (!isoDate) return getTodayDay()
  // date_start is a calendar date — interpret as Eastern weekday when possible
  const d = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(d.getTime())) return getTodayDay()
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
  }).format(d)
  const map: Record<string, DayId> = {
    Mon: 'mon',
    Tue: 'tue',
    Wed: 'wed',
    Thu: 'thu',
    Fri: 'fri',
    Sat: 'sat',
    Sun: 'sun',
  }
  return map[weekday] ?? getTodayDay()
}

function urgencyForBooking(booking: StaffPortalBooking): ActionableUrgency {
  if (!booking.dateStart) return 'soon'
  const start = new Date(`${booking.dateStart}T12:00:00`)
  if (Number.isNaN(start.getTime())) return 'soon'
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  if (booking.dateStart < todayKey) return 'urgent'
  if (booking.dateStart === todayKey) return 'urgent'
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(tomorrow)
  if (booking.dateStart === tomorrowKey) return 'soon'
  return 'normal'
}

function formatBookingDates(booking: StaffPortalBooking): string {
  if (booking.dateStart && booking.dateEnd && booking.dateEnd !== booking.dateStart) {
    return `${booking.dateStart} → ${booking.dateEnd}`
  }
  if (booking.dateStart) return booking.dateStart
  return 'Dates TBD'
}

export function toPortalBookingItem(
  booking: StaffPortalBooking,
): ActionableItem {
  return {
    id: `booking:${booking.id}`,
    kind: 'portal_booking',
    visitId: null,
    bookingId: booking.id,
    clientUserId: booking.clientUserId,
    title: booking.clientName,
    subtitle: `Portal · ${booking.serviceLabel} · ${formatBookingDates(booking)}`,
    statusLabel: 'Booking request',
    weekNumber: CURRENT_WEEK,
    day: parseBookingDay(booking.dateStart),
    timeWindow: 'morning',
    urgency: urgencyForBooking(booking),
    notes: booking.notes,
  }
}

/**
 * Pending / unapproved work from the shared dispatch board.
 * Source: visits with status `pending` or `requested` (voice/manual adds
 * that still need Confirm visit).
 */
export function collectVisitActionableItems(
  visits: Visit[],
  directoryById: Record<string, Household>,
): ActionableItem[] {
  return visits
    .filter(isPendingUnapproved)
    .map((v) =>
      toVisitItem(v, directoryById[v.householdId]?.name ?? v.householdId),
    )
}

export function collectPortalBookingItems(
  bookings: StaffPortalBooking[],
): ActionableItem[] {
  return bookings
    .filter((b) => b.status === 'requested')
    .map(toPortalBookingItem)
}

function urgencyRank(u: ActionableUrgency): number {
  if (u === 'urgent') return 0
  if (u === 'soon') return 1
  return 2
}

function sortActionable(items: ActionableItem[]): ActionableItem[] {
  return [...items].sort((a, b) => {
    const u = urgencyRank(a.urgency) - urgencyRank(b.urgency)
    if (u !== 0) return u
    if (a.kind !== b.kind) {
      // Visits first, then portal booking requests
      return a.kind === 'visit' ? -1 : 1
    }
    if (a.weekNumber !== b.weekNumber) return a.weekNumber - b.weekNumber
    return DAY_ORDER[a.day] - DAY_ORDER[b.day]
  })
}

/**
 * Combined Pending queue: dispatch visits awaiting confirm + portal booking
 * requests. No placeholder scaffolding — empty means clear.
 */
export function resolveActionableList(
  visits: Visit[],
  directoryById: Record<string, Household>,
  portalBookings: StaffPortalBooking[] = [],
): { items: ActionableItem[]; pendingCount: number } {
  const items = sortActionable([
    ...collectVisitActionableItems(visits, directoryById),
    ...collectPortalBookingItems(portalBookings),
  ])
  return { items, pendingCount: items.length }
}
