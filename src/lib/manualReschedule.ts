/**
 * Manual press-and-hold reschedule helpers.
 * Kept separate from optimizeHandlerRoute so window-safe / optimizer workers
 * can share these without fighting NN reorder logic.
 */
import type { Household, LogisticsFlag, Partner, TimeWindow, Visit } from '../types'
import {
  WINDOW_START_MIN,
  parseHardTimeMinutes,
  type MinuteOfDay,
} from './freeTime'
import {
  approxDriveMinutes,
  haversineMiles,
  householdCoords,
  withRouteOrder,
} from './routing'

export const WINDOW_ORDER: Record<TimeWindow, number> = {
  morning: 0,
  afternoon: 1,
  evening: 2,
  late: 3,
}

/** Soft end-of-band (minutes from midnight) for feasibility warnings. */
export const WINDOW_END_MIN: Record<TimeWindow, MinuteOfDay> = {
  morning: 12 * 60,
  afternoon: 17 * 60,
  evening: 20 * 60,
  late: 22 * 60 + 30,
}

/** Drive leg over this many minutes → “impossible / tight route” warn. */
export const LONG_DRIVE_WARN_MIN = 40

export function reorderList<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return [...list]
  }
  const next = [...list]
  const [item] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, item!)
  return next
}

/** Infer the window a stop should adopt from its new neighbors. */
export function inferWindowAtIndex(
  ordered: Visit[],
  index: number,
  fallback: TimeWindow,
): TimeWindow {
  const prev = ordered[index - 1]
  const next = ordered[index + 1]
  if (prev && next && prev.timeWindow === next.timeWindow) {
    return prev.timeWindow
  }
  if (prev) return prev.timeWindow
  if (next) return next.timeWindow
  return fallback
}

export function windowFitsHardTime(
  window: TimeWindow,
  hardTime: string | undefined,
): boolean {
  const parsed = parseHardTimeMinutes(hardTime)
  if (!parsed) return true
  const t = parsed.startMin
  const start = WINDOW_START_MIN[window]
  const end = WINDOW_END_MIN[window]
  // Allow a little bleed before soft start (e.g. 7:45 morning)
  return t >= start - 45 && t < end + 15
}

export interface ManualRescheduleResult {
  /** Visits that changed (routeOrder and/or timeWindow). */
  updates: Visit[]
  /** Full partner-ordered list after the move. */
  ordered: Visit[]
  warnings: LogisticsFlag[]
  movedVisitId: string
  fromIndex: number
  toIndex: number
  windowChanged: boolean
}

/**
 * Reorder a partner’s personal day list, restamp routeOrder, optionally
 * adopt the neighbor window, and collect warn-only feasibility flags.
 */
export function applyPersonalReorder(opts: {
  ordered: Visit[]
  fromIndex: number
  toIndex: number
  partner: Partner
  directory: Household[]
}): ManualRescheduleResult | null {
  const { ordered, fromIndex, toIndex, partner, directory } = opts
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= ordered.length ||
    toIndex >= ordered.length
  ) {
    return null
  }

  const moved = ordered[fromIndex]!
  const reordered = reorderList(ordered, fromIndex, toIndex)
  const inferred = inferWindowAtIndex(reordered, toIndex, moved.timeWindow)
  const windowChanged = inferred !== moved.timeWindow

  const withWindow = reordered.map((v, i) => {
    if (i !== toIndex) return v
    if (!windowChanged) return v
    return { ...v, timeWindow: inferred }
  })

  const stamped = withRouteOrder(withWindow, partner)
  const warnings = assessManualRoute({
    ordered: stamped,
    movedId: moved.id,
    partner,
    directory,
    previousWindow: moved.timeWindow,
  })

  const byId = new Map(ordered.map((v) => [v.id, v]))
  const updates = stamped.filter((v) => {
    const prev = byId.get(v.id)
    if (!prev) return true
    return (
      prev.timeWindow !== v.timeWindow ||
      prev.routeOrder?.[partner] !== v.routeOrder?.[partner]
    )
  })

  return {
    updates,
    ordered: stamped,
    warnings,
    movedVisitId: moved.id,
    fromIndex,
    toIndex,
    windowChanged,
  }
}

/**
 * Dispatch-board reorder: change timeWindow when crossing bands and
 * restamp routeOrder for every partner who claimed the moved walk
 * (and renumber that partner’s same-day claimed stops).
 */
export function applyDispatchReorder(opts: {
  dayVisits: Visit[]
  fromIndex: number
  toIndex: number
  directory: Household[]
}): ManualRescheduleResult | null {
  const { dayVisits, fromIndex, toIndex, directory } = opts
  const active = dayVisits.filter((v) => v.status !== 'canceled')
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= active.length ||
    toIndex >= active.length
  ) {
    return null
  }

  const moved = active[fromIndex]!
  const reordered = reorderList(active, fromIndex, toIndex)
  const inferred = inferWindowAtIndex(reordered, toIndex, moved.timeWindow)
  const windowChanged = inferred !== moved.timeWindow

  let next = reordered.map((v, i) => {
    if (i !== toIndex) return v
    if (!windowChanged) return v
    return { ...v, timeWindow: inferred }
  })

  const partners = new Set<Partner>()
  for (const p of moved.claimedBy) partners.add(p)
  // Also restamp partners who have any claim on the day so relative order sticks
  for (const v of next) {
    for (const p of v.claimedBy) partners.add(p)
  }

  for (const partner of partners) {
    const mine = next.filter((v) => v.claimedBy.includes(partner))
    const stamped = withRouteOrder(mine, partner)
    const stampById = new Map(stamped.map((v) => [v.id, v]))
    next = next.map((v) => stampById.get(v.id) ?? v)
  }

  const warnings = assessManualRoute({
    ordered: next.filter((v) =>
      moved.claimedBy.length
        ? moved.claimedBy.some((p) => v.claimedBy.includes(p))
        : true,
    ),
    movedId: moved.id,
    partner: moved.claimedBy[0] ?? null,
    directory,
    previousWindow: moved.timeWindow,
  })

  const byId = new Map(active.map((v) => [v.id, v]))
  const updates = next.filter((v) => {
    const prev = byId.get(v.id)
    if (!prev) return true
    const routeChanged =
      JSON.stringify(prev.routeOrder ?? {}) !==
      JSON.stringify(v.routeOrder ?? {})
    return prev.timeWindow !== v.timeWindow || routeChanged
  })

  return {
    updates,
    ordered: next,
    warnings,
    movedVisitId: moved.id,
    fromIndex,
    toIndex,
    windowChanged,
  }
}

export function assessManualRoute(opts: {
  ordered: Visit[]
  movedId: string
  partner: Partner | null
  directory: Household[]
  previousWindow: TimeWindow
}): LogisticsFlag[] {
  const flags: LogisticsFlag[] = []
  const byId = Object.fromEntries(opts.directory.map((h) => [h.id, h]))
  const moved = opts.ordered.find((v) => v.id === opts.movedId)
  if (!moved) return flags

  const hhName = byId[moved.householdId]?.name ?? 'Walk'

  if (moved.timeWindow !== opts.previousWindow) {
    flags.push({
      level: 'warn',
      message: `${hhName} moved from ${opts.previousWindow} → ${moved.timeWindow}`,
    })
  }

  if (!windowFitsHardTime(moved.timeWindow, moved.hardTime)) {
    flags.push({
      level: 'warn',
      message: `${hhName} hard time ${moved.hardTime} does not fit the ${moved.timeWindow} window`,
    })
  }

  // Hard-time chronology among visits that still share a window
  const hardInWindow = opts.ordered.filter(
    (v) =>
      v.timeWindow === moved.timeWindow &&
      v.status !== 'canceled' &&
      Boolean(v.hardTime?.trim()) &&
      parseHardTimeMinutes(v.hardTime),
  )
  for (let i = 1; i < hardInWindow.length; i++) {
    const a = hardInWindow[i - 1]!
    const b = hardInWindow[i]!
    const ta = parseHardTimeMinutes(a.hardTime)!.startMin
    const tb = parseHardTimeMinutes(b.hardTime)!.startMin
    if (tb < ta) {
      const aName = byId[a.householdId]?.name ?? 'stop'
      const bName = byId[b.householdId]?.name ?? 'stop'
      flags.push({
        level: 'warn',
        message: `Hard times out of order in ${moved.timeWindow}: ${aName} (${a.hardTime}) before ${bName} (${b.hardTime})`,
      })
      break
    }
  }

  // Sync crow-flies drive check — warn only; maps matrix can refine later
  const route = opts.partner
    ? opts.ordered.filter(
        (v) =>
          v.status !== 'canceled' &&
          v.claimedBy.includes(opts.partner!),
      )
    : opts.ordered.filter((v) => v.status !== 'canceled')

  let cursor = WINDOW_START_MIN[moved.timeWindow]
  let bandStart = true
  for (let i = 0; i < route.length; i++) {
    const cur = route[i]!
    if (cur.timeWindow !== moved.timeWindow) {
      bandStart = true
      continue
    }
    const coords = householdCoords(byId[cur.householdId])
    if (i > 0 && route[i - 1]!.timeWindow === cur.timeWindow) {
      const prev = route[i - 1]!
      const prevC = householdCoords(byId[prev.householdId])
      if (prevC && coords) {
        const miles = haversineMiles(prevC, coords)
        const minutes = approxDriveMinutes(miles)
        cursor += minutes
        if (minutes >= LONG_DRIVE_WARN_MIN) {
          const fromName = byId[prev.householdId]?.name ?? 'stop'
          const toName = byId[cur.householdId]?.name ?? 'stop'
          flags.push({
            level: 'warn',
            message: `Tight/impossible drive ${fromName} → ${toName} (~${minutes} min)`,
          })
        }
      }
    } else if (bandStart) {
      cursor = WINDOW_START_MIN[cur.timeWindow]
      bandStart = false
    }

    const hard = parseHardTimeMinutes(cur.hardTime)
    if (hard) {
      if (cursor > hard.startMin + 10 && cur.id === moved.id) {
        flags.push({
          level: 'warn',
          message: `${hhName} likely arrives after hard time ${cur.hardTime}`,
        })
      }
      cursor = Math.max(cursor, hard.startMin)
    }
    cursor += Math.max(1, cur.durationMin || 30)

    if (
      cur.id === moved.id &&
      cursor > WINDOW_END_MIN[cur.timeWindow] + 20
    ) {
      flags.push({
        level: 'warn',
        message: `${hhName} push may overrun the ${cur.timeWindow} window`,
      })
    }
  }

  return dedupeFlags(flags)
}

function dedupeFlags(flags: LogisticsFlag[]): LogisticsFlag[] {
  const seen = new Set<string>()
  const out: LogisticsFlag[] = []
  for (const f of flags) {
    const key = `${f.level}:${f.message}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(f)
  }
  return out
}
