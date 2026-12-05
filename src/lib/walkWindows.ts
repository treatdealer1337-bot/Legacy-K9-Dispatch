import type {
  DayId,
  Household,
  TimeWindow,
  Visit,
  WalkWindow,
} from '../types'
import { DAYS, resolveDuration } from '../utils'
import { CURRENT_WEEK } from '../data/weeks'

/** Molly’s standing hard walk windows (Legacy K9). */
export const MOLLY_WALK_WINDOWS: Partial<Record<TimeWindow, WalkWindow>> = {
  morning: { start: '8:00 AM', end: '9:00 AM', hard: true },
  afternoon: { start: '2:00 PM', end: '4:00 PM', hard: true },
  evening: { start: '8:00 PM', end: '9:00 PM', hard: true },
}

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
  const price = household.typicalPrice ?? 0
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
        price,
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

/** Households that should auto-populate hard walk windows onto a week. */
export function householdsWithHardWalkWindows(
  directory: Household[],
): Household[] {
  return directory.filter((h) => {
    if (!h.recurringSlots?.length || !h.walkWindows) return false
    return h.recurringSlots.some((s) => h.walkWindows?.[s]?.hard)
  })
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
