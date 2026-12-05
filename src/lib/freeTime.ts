import type { Partner, TimeWindow, Visit } from '../types'
import { personalDayVisits } from './dayCoverage'

/** Minutes from midnight. */
export type MinuteOfDay = number

export interface TimeInterval {
  startMin: MinuteOfDay
  endMin: MinuteOfDay
}

export interface FreeSlot extends TimeInterval {
  /** Partner(s) free during this slot */
  partners: Partner[]
  kind: 'solo' | 'shared'
}

/** Soft window anchors when a visit has no parseable hard time. */
export const WINDOW_START_MIN: Record<TimeWindow, MinuteOfDay> = {
  morning: 8 * 60,
  afternoon: 12 * 60,
  evening: 17 * 60,
  late: 20 * 60,
}

/** Workday bounds used for free-time gaps (local clock). */
export const FREE_DAY_START_MIN = 7 * 60
export const FREE_DAY_END_MIN = 21 * 60

/**
 * Default home-care buffer (minutes) carved from each side of a gap so
 * travel home + own-dog care never counts as free / meetup time.
 * Override via schedule prefs (`lk9-home-care-buffer-min`).
 */
export const DEFAULT_HOME_CARE_BUFFER_MIN = 30

/** Ignore tiny leftover scraps after buffer (minutes). */
export const MIN_FREE_SLOT_MIN = 15

const PARTNERS: Partner[] = ['Chase', 'Christina']

export function formatClock(min: MinuteOfDay): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)))
  let h = Math.floor(clamped / 60)
  const m = clamped % 60
  const ap = h >= 12 ? 'PM' : 'AM'
  h = h % 12
  if (h === 0) h = 12
  return `${h}:${String(m).padStart(2, '0')} ${ap}`
}

export function formatInterval(slot: TimeInterval): string {
  return `${formatClock(slot.startMin)}–${formatClock(slot.endMin)}`
}

/** Parse "10:00 AM", "10:00AM", "10 AM", or range "12–8" / "12-8" (noon–8pm). */
export function parseHardTimeMinutes(
  hardTime: string | undefined,
): { startMin: MinuteOfDay; endMin?: MinuteOfDay } | null {
  if (!hardTime?.trim()) return null
  const raw = hardTime.trim()

  const range = raw.match(
    /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*[–\-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i,
  )
  if (range) {
    const startH = Number(range[1])
    const startM = Number(range[2] ?? 0)
    const endH = Number(range[4])
    const endM = Number(range[5] ?? 0)
    let startAp = range[3]?.toUpperCase()
    let endAp = range[6]?.toUpperCase()
    // "12–8" day sits → noon to 8 PM
    if (!startAp && !endAp && startH <= 12 && endH <= 12 && endH < startH) {
      startAp = 'PM'
      endAp = 'PM'
    } else if (!startAp && !endAp && startH === 12) {
      startAp = 'PM'
      endAp = 'PM'
    } else if (!startAp && !endAp) {
      startAp = startH < 7 ? 'PM' : 'AM'
      endAp = endH < 12 ? 'PM' : endH === 12 ? 'PM' : 'PM'
    }
    const startMin = toMinutes(startH, startM, startAp ?? 'AM')
    const endMin = toMinutes(endH, endM, endAp ?? 'PM')
    if (endMin > startMin) return { startMin, endMin }
    return { startMin }
  }

  const single = raw.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i)
  if (!single) return null
  return {
    startMin: toMinutes(
      Number(single[1]),
      Number(single[2] ?? 0),
      single[3].toUpperCase(),
    ),
  }
}

function toMinutes(hour: number, minute: number, ap: string): MinuteOfDay {
  let h = hour % 12
  if (ap.toUpperCase() === 'PM') h += 12
  return h * 60 + minute
}

/**
 * Estimate busy [start, end) blocks for a partner's claimed visits.
 * Uses hardTime when parseable; otherwise stacks by route/window order
 * from each soft window's anchor.
 */
export function estimateBusyBlocks(
  dayVisits: Visit[],
  partner: Partner,
): TimeInterval[] {
  const mine = personalDayVisits(dayVisits, partner)
  if (mine.length === 0) return []

  const cursorByWindow: Partial<Record<TimeWindow, MinuteOfDay>> = {}
  const blocks: TimeInterval[] = []

  for (const visit of mine) {
    const duration = Math.max(1, visit.durationMin || 30)
    const parsed = parseHardTimeMinutes(visit.hardTime)
    let start: MinuteOfDay
    let end: MinuteOfDay

    if (parsed?.endMin != null) {
      start = parsed.startMin
      end = parsed.endMin
    } else if (parsed) {
      start = parsed.startMin
      end = start + duration
    } else {
      const anchor = WINDOW_START_MIN[visit.timeWindow]
      const cursor = cursorByWindow[visit.timeWindow] ?? anchor
      start = cursor
      end = start + duration
      cursorByWindow[visit.timeWindow] = end
    }

    blocks.push({ startMin: start, endMin: Math.max(start + 1, end) })
  }

  return mergeIntervals(blocks)
}

export function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  if (intervals.length === 0) return []
  const sorted = [...intervals].sort(
    (a, b) => a.startMin - b.startMin || a.endMin - b.endMin,
  )
  const out: TimeInterval[] = [{ ...sorted[0]! }]
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!
    const last = out[out.length - 1]!
    if (cur.startMin <= last.endMin) {
      last.endMin = Math.max(last.endMin, cur.endMin)
    } else {
      out.push({ ...cur })
    }
  }
  return out
}

/**
 * Gaps inside the workday that are not busy, then shrink each gap by
 * `bufferMin` on both ends (home-care). Remaining ≥ MIN_FREE_SLOT_MIN
 * is free time.
 */
export function freeSlotsFromBusy(
  busy: TimeInterval[],
  bufferMin: number = DEFAULT_HOME_CARE_BUFFER_MIN,
  dayStart: MinuteOfDay = FREE_DAY_START_MIN,
  dayEnd: MinuteOfDay = FREE_DAY_END_MIN,
): TimeInterval[] {
  const merged = mergeIntervals(
    busy.filter((b) => b.endMin > dayStart && b.startMin < dayEnd),
  )
  const gaps: TimeInterval[] = []
  let cursor = dayStart
  for (const b of merged) {
    const start = Math.max(dayStart, b.startMin)
    const end = Math.min(dayEnd, b.endMin)
    if (start > cursor) gaps.push({ startMin: cursor, endMin: start })
    cursor = Math.max(cursor, end)
  }
  if (cursor < dayEnd) gaps.push({ startMin: cursor, endMin: dayEnd })

  const buffer = Math.max(0, bufferMin)
  const free: TimeInterval[] = []
  for (const gap of gaps) {
    const start = gap.startMin + buffer
    const end = gap.endMin - buffer
    if (end - start >= MIN_FREE_SLOT_MIN) {
      free.push({ startMin: start, endMin: end })
    }
  }
  return free
}

export function intersectIntervals(
  a: TimeInterval[],
  b: TimeInterval[],
): TimeInterval[] {
  const out: TimeInterval[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const left = a[i]!
    const right = b[j]!
    const start = Math.max(left.startMin, right.startMin)
    const end = Math.min(left.endMin, right.endMin)
    if (end - start >= MIN_FREE_SLOT_MIN) {
      out.push({ startMin: start, endMin: end })
    }
    if (left.endMin < right.endMin) i += 1
    else j += 1
  }
  return out
}

export function subtractIntervals(
  base: TimeInterval[],
  cut: TimeInterval[],
): TimeInterval[] {
  let remaining = [...base]
  for (const c of cut) {
    const next: TimeInterval[] = []
    for (const r of remaining) {
      if (c.endMin <= r.startMin || c.startMin >= r.endMin) {
        next.push(r)
        continue
      }
      if (c.startMin > r.startMin) {
        next.push({ startMin: r.startMin, endMin: c.startMin })
      }
      if (c.endMin < r.endMin) {
        next.push({ startMin: c.endMin, endMin: r.endMin })
      }
    }
    remaining = next.filter((x) => x.endMin - x.startMin >= MIN_FREE_SLOT_MIN)
  }
  return remaining
}

export interface DayFreeTime {
  chase: TimeInterval[]
  christina: TimeInterval[]
  shared: TimeInterval[]
  chaseSolo: TimeInterval[]
  christinaSolo: TimeInterval[]
  bufferMin: number
}

/** Compute free / shared / solo slots for one dispatch day. */
export function computeDayFreeTime(
  dayVisits: Visit[],
  bufferMin: number = DEFAULT_HOME_CARE_BUFFER_MIN,
): DayFreeTime {
  const chaseBusy = estimateBusyBlocks(dayVisits, 'Chase')
  const christinaBusy = estimateBusyBlocks(dayVisits, 'Christina')
  const chase = freeSlotsFromBusy(chaseBusy, bufferMin)
  const christina = freeSlotsFromBusy(christinaBusy, bufferMin)
  const shared = intersectIntervals(chase, christina)
  return {
    chase,
    christina,
    shared,
    chaseSolo: subtractIntervals(chase, shared),
    christinaSolo: subtractIntervals(christina, shared),
    bufferMin,
  }
}

export function slotsForPartner(
  day: DayFreeTime,
  partner: Partner,
): FreeSlot[] {
  const shared: FreeSlot[] = day.shared.map((s) => ({
    ...s,
    partners: [...PARTNERS],
    kind: 'shared' as const,
  }))
  const soloSrc = partner === 'Chase' ? day.chaseSolo : day.christinaSolo
  const solo: FreeSlot[] = soloSrc.map((s) => ({
    ...s,
    partners: [partner],
    kind: 'solo' as const,
  }))
  return [...shared, ...solo].sort(
    (a, b) => a.startMin - b.startMin || a.endMin - b.endMin,
  )
}
