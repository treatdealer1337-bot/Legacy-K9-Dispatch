import type {
  DayId,
  Household,
  TimeWindow,
  Visit,
  WalkWindow,
} from '../types'
import { DAYS, resolveDuration } from '../utils'
import { CURRENT_WEEK } from '../data/weeks'
import { inheritVisitPrice } from './clientRates'

/** Molly’s standing hard walk windows (Legacy K9). */
export const MOLLY_WALK_WINDOWS: Partial<Record<TimeWindow, WalkWindow>> = {
  morning: { start: '8:00 AM', end: '9:00 AM', hard: true },
  afternoon: { start: '2:00 PM', end: '4:00 PM', hard: true },
  evening: { start: '8:00 PM', end: '9:00 PM', hard: true },
}

/**
 * Occasional walk Coco — NOT pet-sit Coco / Coconut (`hh-coco`).
 * Same hard windows as Molly; when booked, three walks pair band-for-band.
 */
export const COCO_OCCASIONAL_ID = 'hh-coco-walk'
export const MOLLY_HOUSEHOLD_ID = 'hh-molly'
/** Pet-sit Coco (Coconut) — keep separate from occasional hh-coco-walk. */
export const COCO_SIT_ID = 'hh-coco'

/** Next business week relative to the live board (Week 47 → 48). */
export const NEXT_WEEK = CURRENT_WEEK + 1

export function formatWalkHardTime(window: WalkWindow): string {
  return `${window.start}–${window.end}`
}

/** Hard-time string for a household slot, if that slot is a hard walk window. */
export function hardTimeForSlot(
  household: Household | undefined,
  slot: TimeWindow,
): string | undefined {
  const ww = household?.walkWindows?.[slot]
  if (!ww?.hard) return undefined
  return formatWalkHardTime(ww)
}

export function visitIdForRecurring(
  weekNumber: number,
  day: DayId,
  householdId: string,
  slot: TimeWindow,
): string {
  return `w${weekNumber}-${day}-${householdId}-${slot}`
}

/**
 * Build confirmed recurring visits for one household × week from
 * `recurringSlots` + hard `walkWindows`.
 */
export function buildRecurringWeekVisits(
  household: Household,
  weekNumber: number,
): Visit[] {
  const slots = household.recurringSlots ?? []
  if (slots.length === 0) return []

  const serviceType = household.defaultService
  const durationMin = resolveDuration(household, serviceType)
  const inherited = inheritVisitPrice(household, serviceType)
  const out: Visit[] = []

  for (const day of DAYS.map((d) => d.id)) {
    for (const slot of slots) {
      out.push({
        id: visitIdForRecurring(weekNumber, day, household.id, slot),
        weekNumber,
        householdId: household.id,
        day,
        timeWindow: slot,
        hardTime: hardTimeForSlot(household, slot),
        durationMin,
        price: inherited.price,
        priceStatus: inherited.priceStatus,
        serviceId: inherited.serviceId,
        serviceType,
        status: 'confirmed',
        claimedBy: [],
        notes: household.walkWindows?.[slot]?.hard
          ? `Hard window ${formatWalkHardTime(household.walkWindows[slot]!)}`
          : undefined,
      })
    }
  }
  return out
}

/**
 * Core clients with hard walk windows auto-fill a whole week (Molly).
 * Occasional clients (Coco) only expand on booked days — not here.
 */
export function householdsWithHardWalkWindows(
  directory: Household[],
): Household[] {
  return directory.filter((h) => {
    if (h.classification !== 'core') return false
    if (!h.recurringSlots?.length || !h.walkWindows) return false
    return h.recurringSlots.some((s) => h.walkWindows?.[s]?.hard)
  })
}

/**
 * Build the three same-band walks for an occasional paired client on one day
 * (Coco morning/afternoon/evening alongside Molly’s hard windows).
 */
export function buildPairedDayVisits(
  household: Household,
  weekNumber: number,
  day: DayId,
): Visit[] {
  const slots =
    household.recurringSlots?.length
      ? household.recurringSlots
      : (['morning', 'afternoon', 'evening'] as TimeWindow[])
  const serviceType = household.defaultService
  const durationMin = resolveDuration(household, serviceType)
  const inherited = inheritVisitPrice(household, serviceType)
  return slots.map((slot) => ({
    id: visitIdForRecurring(weekNumber, day, household.id, slot),
    weekNumber,
    householdId: household.id,
    day,
    timeWindow: slot,
    hardTime: hardTimeForSlot(household, slot),
    durationMin,
    price: inherited.price,
    priceStatus: inherited.priceStatus,
    serviceId: inherited.serviceId,
    serviceType,
    status: 'confirmed' as const,
    claimedBy: [] as Visit['claimedBy'],
    notes: household.routePairWithHouseholdId
      ? `Paired with Molly · ${slot}${
          hardTimeForSlot(household, slot)
            ? ` · ${hardTimeForSlot(household, slot)}`
            : ''
        }`
      : hardTimeForSlot(household, slot)
        ? `Hard window ${hardTimeForSlot(household, slot)}`
        : undefined,
  }))
}

/** True when booking this household should expand to all recurring slots. */
export function expandsToPairedDaySlots(household: Household | undefined): boolean {
  return Boolean(
    household?.routePairWithHouseholdId &&
      household.recurringSlots &&
      household.recurringSlots.length > 1,
  )
}

/**
 * Visits missing from `existing` for hard-window recurring households
 * on `weekNumber` (idempotent by visit id).
 */
export function missingRecurringWeekVisits(
  directory: Household[],
  existing: Visit[],
  weekNumber: number,
): Visit[] {
  const ids = new Set(existing.map((v) => v.id))
  const missing: Visit[] = []
  for (const hh of householdsWithHardWalkWindows(directory)) {
    for (const visit of buildRecurringWeekVisits(hh, weekNumber)) {
      if (!ids.has(visit.id)) missing.push(visit)
    }
  }
  return missing
}

/**
 * Hard-window slots missing from the live week when seed used index-based
 * visit ids (Week 47) instead of `…-{slot}` recurring ids. Idempotent by
 * household + day + timeWindow — does not duplicate an existing Molly evening
 * just because its id is `w47-sat-hh-molly-13` rather than `…-evening`.
 */
export function missingHardWindowSlotVisits(
  directory: Household[],
  existing: Visit[],
  weekNumber: number,
): Visit[] {
  const covered = new Set(
    existing
      .filter((v) => v.weekNumber === weekNumber)
      .map((v) => `${v.householdId}|${v.day}|${v.timeWindow}`),
  )
  const missing: Visit[] = []
  for (const hh of householdsWithHardWalkWindows(directory)) {
    for (const visit of buildRecurringWeekVisits(hh, weekNumber)) {
      const key = `${visit.householdId}|${visit.day}|${visit.timeWindow}`
      if (covered.has(key)) continue
      missing.push(visit)
      covered.add(key)
    }
  }
  return missing
}
