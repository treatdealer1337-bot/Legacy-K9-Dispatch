import type { DayId } from '../types'

/** Chase's live schedule week for this slice (matches Week 47 seed) */
export const CURRENT_WEEK = 47

/** Calendar "today" for highlight — Friday, December 4, 2026 */
export const TODAY_DATE = new Date(2026, 11, 4)

export const TODAY_DAY: DayId = 'fri'

export function weekLabel(weekNumber: number): string {
  return `Week ${weekNumber}`
}

export function isTodayInWeek(weekNumber: number, day: DayId): boolean {
  return weekNumber === CURRENT_WEEK && day === TODAY_DAY
}
