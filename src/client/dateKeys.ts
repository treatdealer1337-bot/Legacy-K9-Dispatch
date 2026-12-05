/** Calendar date helpers for the client portal (YYYY-MM-DD, no time zone drift). */

const KEY_RE = /^\d{4}-\d{2}-\d{2}$/

export function isDateKey(value: string): boolean {
  return KEY_RE.test(value)
}

/** Parse a YYYY-MM-DD key as a local calendar day at noon (avoids DST edge flips). */
export function parseDateKey(key: string): Date | null {
  if (!isDateKey(key)) return null
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d, 12, 0, 0, 0)
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null
  }
  return date
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function compareDateKeys(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

export function addMonths(date: Date, delta: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth() + delta, 1, 12, 0, 0, 0)
  return next
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0)
}

/** Inclusive list of YYYY-MM-DD keys from start through end. */
export function eachDateKey(start: string, end: string): string[] {
  const a = parseDateKey(start)
  const b = parseDateKey(end)
  if (!a || !b) return []
  const from = compareDateKeys(start, end) <= 0 ? a : b
  const to = compareDateKeys(start, end) <= 0 ? b : a
  const keys: string[] = []
  const cursor = new Date(from)
  while (cursor.getTime() <= to.getTime()) {
    keys.push(toDateKey(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return keys
}

export function formatDateKeyLabel(key: string): string {
  const date = parseDateKey(key)
  if (!date) return key
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function monthTitle(date: Date): string {
  return date.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Soft holiday labels for sit-range notices — names only, no dollar amounts.
 * Rates stay custom / TBD; handlers confirm any holiday rate later.
 */
export function holidayNameForKey(key: string): string | null {
  const date = parseDateKey(key)
  if (!date) return null
  const y = date.getFullYear()
  const m = date.getMonth()
  const d = date.getDate()

  if (m === 0 && d === 1) return "New Year's Day"
  if (m === 6 && d === 4) return 'Independence Day'
  if (m === 10 && d === 11) return 'Veterans Day'
  if (m === 11 && d === 25) return 'Christmas Day'

  // Floating Mondays / Thursday
  if (m === 0 && d === nthWeekdayOfMonth(y, 0, 1, 3)) return 'Martin Luther King Jr. Day'
  if (m === 1 && d === nthWeekdayOfMonth(y, 1, 1, 3)) return "Presidents' Day"
  if (m === 4 && d === lastWeekdayOfMonth(y, 4, 1)) return 'Memorial Day'
  if (m === 8 && d === nthWeekdayOfMonth(y, 8, 1, 1)) return 'Labor Day'
  if (m === 9 && d === nthWeekdayOfMonth(y, 9, 1, 2)) return 'Columbus Day'
  if (m === 10 && d === nthWeekdayOfMonth(y, 10, 4, 4)) return 'Thanksgiving'

  return null
}

export function holidaysInRange(start: string, end: string): { key: string; name: string }[] {
  const out: { key: string; name: string }[] = []
  for (const key of eachDateKey(start, end)) {
    const name = holidayNameForKey(key)
    if (name) out.push({ key, name })
  }
  return out
}

function nthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number,
  n: number,
): number {
  let count = 0
  for (let day = 1; day <= 31; day++) {
    const date = new Date(year, month, day, 12, 0, 0, 0)
    if (date.getMonth() !== month) break
    if (date.getDay() === weekday) {
      count += 1
      if (count === n) return day
    }
  }
  return -1
}

function lastWeekdayOfMonth(year: number, month: number, weekday: number): number {
  const last = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate()
  for (let day = last; day >= 1; day--) {
    const date = new Date(year, month, day, 12, 0, 0, 0)
    if (date.getDay() === weekday) return day
  }
  return -1
}
