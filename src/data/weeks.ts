import type { DayId } from '../types'

/** Chase's live schedule week for this slice (matches Week 47 seed) */
export const CURRENT_WEEK = 47

/** Business timezone for calendar "today" (dispatch day tabs). */
export const DISPATCH_TIME_ZONE = 'America/New_York'

const WEEKDAY_TO_DAY_ID: Record<string, DayId> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
}

/** Eastern calendar date as YYYY-MM-DD. */
export function getEasternDateKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: DISPATCH_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Current weekday as DayId in America/New_York. */
export function getTodayDay(now: Date = new Date()): DayId {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: DISPATCH_TIME_ZONE,
    weekday: 'short',
  }).format(now)
  return WEEKDAY_TO_DAY_ID[weekday] ?? 'mon'
}

/**
 * Milliseconds until the next America/New_York midnight after `now`.
 * DST-safe via binary search on the Eastern date key.
 */
export function msUntilNextEasternMidnight(now: Date = new Date()): number {
  const currentKey = getEasternDateKey(now)
  let lo = now.getTime()
  let hi = now.getTime() + 36 * 60 * 60 * 1000
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (getEasternDateKey(new Date(mid)) === currentKey) lo = mid
    else hi = mid
  }
  return Math.max(0, hi - now.getTime())
}

/** @deprecated Prefer getTodayDay() — kept for any leftover static imports. */
export const TODAY_DAY: DayId = getTodayDay()

/** @deprecated Prefer getEasternDateKey() — was a frozen demo Friday. */
export const TODAY_DATE = new Date(
  `${getEasternDateKey()}T12:00:00`,
)

export function weekLabel(weekNumber: number): string {
  return `Week ${weekNumber}`
}

export function isTodayInWeek(
  weekNumber: number,
  day: DayId,
  todayDay: DayId = getTodayDay(),
): boolean {
  return weekNumber === CURRENT_WEEK && day === todayDay
}
