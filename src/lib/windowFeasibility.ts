/**
 * Window-safe route feasibility (LH-24).
 *
 * Isolated from optimize/NN so Molly hard-window product work can land
 * without fighting this module. Uses road-matrix durations + soft band
 * bounds / hardTime appointments to accept or reject a stop sequence.
 */
import type { Partner, TimeWindow, Visit } from '../types'
import { isDayStay } from '../utils'
import {
  formatClock,
  parseHardTimeMinutes,
  WINDOW_START_MIN,
  type MinuteOfDay,
} from './freeTime'

/** Soft band end = next band start (late closes at 10 PM). */
export const WINDOW_END_MIN: Record<TimeWindow, MinuteOfDay> = {
  morning: 12 * 60,
  afternoon: 17 * 60,
  evening: 20 * 60,
  late: 22 * 60,
}

export { WINDOW_START_MIN }

export type RouteConflictKind =
  | 'missed_hard_time'
  | 'overflow_window'
  | 'unreachable'
  | 'no_feasible_order'

export interface RouteConflict {
  partner: Partner
  timeWindow: TimeWindow
  visitId: string
  householdLabel: string
  kind: RouteConflictKind
  detail: string
  arrivalMin?: MinuteOfDay
  limitMin?: MinuteOfDay
}

export interface ServiceWindow {
  earliestStart: MinuteOfDay
  /** Latest allowed service start (inclusive). */
  latestStart: MinuteOfDay
  /** Latest allowed service end. */
  latestEnd: MinuteOfDay
  /** True when hardTime is a fixed appointment (wait if early). */
  fixedStart: boolean
}

export interface StopSim {
  visit: Visit
  arriveMin: MinuteOfDay
  startMin: MinuteOfDay
  endMin: MinuteOfDay
  driveMin: number
}

export interface SequenceEval {
  ok: boolean
  stops: StopSim[]
  conflicts: Omit<RouteConflict, 'partner'>[]
  totalDriveMin: number
  endClockMin: MinuteOfDay
  endPointIdx: number
}

export interface BandFeasibleOrder {
  ordered: Visit[]
  feasible: boolean
  conflicts: Omit<RouteConflict, 'partner'>[]
  endClockMin: MinuteOfDay
  endPointIdx: number
  totalDriveMin: number
}

const MAX_PERM_FREE = 6

export function softWindowBounds(window: TimeWindow): {
  startMin: MinuteOfDay
  endMin: MinuteOfDay
} {
  return {
    startMin: WINDOW_START_MIN[window],
    endMin: WINDOW_END_MIN[window],
  }
}

/** Allowed on-site window for one visit (hardTime beats soft band). */
export function serviceWindowForVisit(visit: Visit): ServiceWindow {
  const duration = Math.max(1, visit.durationMin || 30)
  const soft = softWindowBounds(visit.timeWindow)
  const parsed = parseHardTimeMinutes(visit.hardTime)

  if (parsed?.endMin != null) {
    const earliestStart = parsed.startMin
    const latestEnd = parsed.endMin
    const latestStart = Math.max(earliestStart, latestEnd - duration)
    return {
      earliestStart,
      latestStart,
      latestEnd,
      fixedStart: false,
    }
  }

  if (parsed) {
    return {
      earliestStart: parsed.startMin,
      latestStart: parsed.startMin,
      latestEnd: parsed.startMin + duration,
      fixedStart: true,
    }
  }

  // Day stays without a parseable hard range: don't force soft band end.
  if (isDayStay(visit)) {
    return {
      earliestStart: soft.startMin,
      latestStart: soft.endMin,
      latestEnd: 22 * 60,
      fixedStart: false,
    }
  }

  return {
    earliestStart: soft.startMin,
    latestStart: Math.max(soft.startMin, soft.endMin - duration),
    latestEnd: soft.endMin,
    fixedStart: false,
  }
}

function driveMinutes(
  durations: number[][],
  fromIdx: number,
  toIdx: number,
): number | null {
  if (fromIdx < 0 || toIdx < 0) return 0
  const sec = durations[fromIdx]?.[toIdx]
  if (sec == null || !Number.isFinite(sec)) return null
  return Math.max(0, Math.round(sec / 60))
}

/**
 * Simulate arrival / service times for an ordered stop list.
 * `startPointIdx` is the matrix index of the location we leave from
 * (Home or previous band's last stop). `clockMin` is departure-ready time.
 */
export function evaluateSequence(opts: {
  ordered: Visit[]
  visitPointIndex: Map<string, number>
  durations: number[][]
  startPointIdx: number
  clockMin: MinuteOfDay
  householdLabel: (visit: Visit) => string
}): SequenceEval {
  const {
    ordered,
    visitPointIndex,
    durations,
    startPointIdx,
    clockMin,
    householdLabel,
  } = opts

  const stops: StopSim[] = []
  const conflicts: Omit<RouteConflict, 'partner'>[] = []
  let clock = clockMin
  let pointIdx = startPointIdx
  let totalDriveMin = 0

  for (const visit of ordered) {
    const win = serviceWindowForVisit(visit)
    const duration = Math.max(1, visit.durationMin || 30)
    const nextIdx = visitPointIndex.get(visit.id)
    const label = householdLabel(visit)

    let driveMin = 0
    if (nextIdx != null && pointIdx >= 0) {
      const d = driveMinutes(durations, pointIdx, nextIdx)
      if (d == null) {
        conflicts.push({
          timeWindow: visit.timeWindow,
          visitId: visit.id,
          householdLabel: label,
          kind: 'unreachable',
          detail: `No road time to ${label}`,
        })
        driveMin = 0
      } else {
        driveMin = d
      }
    } else if (nextIdx != null && pointIdx < 0) {
      driveMin = 0
    }

    const arriveMin = clock + driveMin
    totalDriveMin += driveMin

    let startMin: MinuteOfDay
    if (win.fixedStart) {
      if (arriveMin > win.latestStart) {
        conflicts.push({
          timeWindow: visit.timeWindow,
          visitId: visit.id,
          householdLabel: label,
          kind: 'missed_hard_time',
          detail: `Can't reach ${label} by ${formatClock(win.latestStart)} (arrive ~${formatClock(arriveMin)})`,
          arrivalMin: arriveMin,
          limitMin: win.latestStart,
        })
        startMin = arriveMin
      } else {
        startMin = win.latestStart
      }
    } else {
      startMin = Math.max(arriveMin, win.earliestStart)
      if (startMin > win.latestStart) {
        conflicts.push({
          timeWindow: visit.timeWindow,
          visitId: visit.id,
          householdLabel: label,
          kind: 'overflow_window',
          detail: `${label} would start ~${formatClock(startMin)}, past ${formatClock(win.latestStart)} ${visit.timeWindow} limit`,
          arrivalMin: startMin,
          limitMin: win.latestStart,
        })
      }
    }

    const endMin = startMin + duration
    if (!win.fixedStart && endMin > win.latestEnd + 0.5) {
      // Avoid duplicate if we already flagged late start for same overflow.
      const already = conflicts.some(
        (c) => c.visitId === visit.id && c.kind === 'overflow_window',
      )
      if (!already) {
        conflicts.push({
          timeWindow: visit.timeWindow,
          visitId: visit.id,
          householdLabel: label,
          kind: 'overflow_window',
          detail: `${label} finishes ~${formatClock(endMin)}, past ${formatClock(win.latestEnd)} ${visit.timeWindow} window`,
          arrivalMin: endMin,
          limitMin: win.latestEnd,
        })
      }
    }

    stops.push({ visit, arriveMin, startMin, endMin, driveMin })
    clock = endMin
    if (nextIdx != null) pointIdx = nextIdx
  }

  return {
    ok: conflicts.length === 0,
    stops,
    conflicts,
    totalDriveMin,
    endClockMin: clock,
    endPointIdx: pointIdx,
  }
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items]
  const out: T[][] = []
  for (let i = 0; i < items.length; i++) {
    const head = items[i]!
    const rest = items.filter((_, j) => j !== i)
    for (const p of permutations(rest)) out.push([head, ...p])
  }
  return out
}

/** Preserve relative order of `fixed` while weaving in `mobile` perm. */
function weavePreservingFixed<T extends { id: string }>(
  fixed: T[],
  mobile: T[],
): T[][] {
  if (fixed.length === 0) return permutations(mobile)
  if (mobile.length === 0) return [fixed]

  const total = fixed.length + mobile.length
  const slots = total
  // Choose positions for fixed items among `slots`, keeping order.
  const results: T[][] = []
  const choose = (start: number, need: number, picked: number[]) => {
    if (need === 0) {
      const seq: T[] = []
      let fi = 0
      let mi = 0
      const fixedSlots = new Set(picked)
      for (let i = 0; i < slots; i++) {
        if (fixedSlots.has(i)) seq.push(fixed[fi++]!)
        else seq.push(mobile[mi++]!)
      }
      results.push(seq)
      return
    }
    for (let i = start; i <= slots - need; i++) {
      choose(i + 1, need - 1, [...picked, i])
    }
  }
  choose(0, fixed.length, [])
  return results
}

function nearestNeighborOrder(
  visits: Visit[],
  visitPointIndex: Map<string, number>,
  durations: number[][],
  startIdx: number,
): Visit[] {
  if (visits.length <= 1) return [...visits]
  const remaining = [...visits]
  remaining.sort((a, b) => {
    const ia = visitPointIndex.get(a.id)
    const ib = visitPointIndex.get(b.id)
    if (ia == null && ib == null) return a.id.localeCompare(b.id)
    if (ia == null) return 1
    if (ib == null) return -1
    const da = durations[startIdx]?.[ia] ?? Infinity
    const db = durations[startIdx]?.[ib] ?? Infinity
    return da - db || a.id.localeCompare(b.id)
  })
  const route: Visit[] = [remaining.shift()!]
  while (remaining.length) {
    const last = route[route.length - 1]!
    const lastI = visitPointIndex.get(last.id)
    let bestI = 0
    let bestD = Infinity
    for (let i = 0; i < remaining.length; i++) {
      const idx = visitPointIndex.get(remaining[i]!.id)
      const d =
        lastI == null || idx == null
          ? Infinity
          : (durations[lastI]?.[idx] ?? Infinity)
      if (d < bestD) {
        bestD = d
        bestI = i
      }
    }
    route.push(remaining.splice(bestI, 1)[0]!)
  }
  return route
}

function twoOptNeighbors(route: Visit[]): Visit[][] {
  const out: Visit[][] = []
  for (let i = 0; i < route.length - 1; i++) {
    for (let j = i + 1; j < route.length; j++) {
      const next = [...route]
      const tmp = next[i]!
      next[i] = next[j]!
      next[j] = tmp
      out.push(next)
    }
  }
  return out
}

/**
 * Order one time-window band so hard appointments + soft bounds are met
 * given road travel times. Returns conflicts when no sequence fits.
 */
/** Count how many route-pair households in this band are not adjacent. */
export function countPairBreaks(
  seq: Visit[],
  pairWithHouseholdId: (householdId: string) => string | undefined,
): number {
  const indexes = new Map<string, number[]>()
  seq.forEach((v, i) => {
    const list = indexes.get(v.householdId) ?? []
    list.push(i)
    indexes.set(v.householdId, list)
  })
  let breaks = 0
  const seen = new Set<string>()
  for (const v of seq) {
    const partner = pairWithHouseholdId(v.householdId)
    if (!partner || !indexes.has(partner)) continue
    const key = [v.householdId, partner].sort().join('|')
    if (seen.has(key)) continue
    seen.add(key)
    const a = indexes.get(v.householdId)![0]!
    const b = indexes.get(partner)![0]!
    if (Math.abs(a - b) !== 1) breaks += 1
  }
  return breaks
}

export function orderBandWindowSafe(opts: {
  band: Visit[]
  visitPointIndex: Map<string, number>
  durations: number[][]
  startPointIdx: number
  clockMin: MinuteOfDay
  householdLabel: (visit: Visit) => string
  /** Optional: householdId → paired householdId for adjacency preference. */
  pairWithHouseholdId?: (householdId: string) => string | undefined
}): BandFeasibleOrder {
  const {
    band,
    visitPointIndex,
    durations,
    startPointIdx,
    clockMin,
    householdLabel,
  } = opts

  if (band.length === 0) {
    return {
      ordered: [],
      feasible: true,
      conflicts: [],
      endClockMin: clockMin,
      endPointIdx: startPointIdx,
      totalDriveMin: 0,
    }
  }

  if (band.length === 1) {
    const eval1 = evaluateSequence({
      ordered: band,
      visitPointIndex,
      durations,
      startPointIdx,
      clockMin,
      householdLabel,
    })
    return {
      ordered: band,
      feasible: eval1.ok,
      conflicts: eval1.conflicts,
      endClockMin: eval1.endClockMin,
      endPointIdx: eval1.endPointIdx,
      totalDriveMin: eval1.totalDriveMin,
    }
  }

  const pairWith = opts.pairWithHouseholdId ?? (() => undefined)

  const stays = band.filter((v) => isDayStay(v))
  const hard = band
    .filter((v) => !isDayStay(v) && Boolean(v.hardTime?.trim()))
    .sort((a, b) => {
      const as = parseHardTimeMinutes(a.hardTime)?.startMin ?? 0
      const bs = parseHardTimeMinutes(b.hardTime)?.startMin ?? 0
      if (as !== bs) return as - bs
      // Prefer pair target (Molly) before paired client (Coco) when same window
      const aIsTarget = pairWith(b.householdId) === a.householdId
      const bIsTarget = pairWith(a.householdId) === b.householdId
      if (aIsTarget !== bIsTarget) return aIsTarget ? -1 : 1
      return a.id.localeCompare(b.id)
    })
  const freeAll = band.filter((v) => !isDayStay(v) && !v.hardTime?.trim())
  const freeGeo = freeAll.filter((v) => visitPointIndex.has(v.id))
  const freeUngeo = freeAll
    .filter((v) => !visitPointIndex.has(v.id))
    .sort((a, b) => a.id.localeCompare(b.id))

  const score = (seq: Visit[]) =>
    evaluateSequence({
      ordered: seq,
      visitPointIndex,
      durations,
      startPointIdx,
      clockMin,
      householdLabel,
    })

  const candidates: Visit[][] = []

  // Weave free stops around hard appointments (preserve hard chronological order).
  const mobile = freeGeo
  if (mobile.length <= MAX_PERM_FREE) {
    if (hard.length === 0) {
      for (const perm of permutations(mobile)) {
        candidates.push([...perm, ...freeUngeo, ...stays])
      }
    } else {
      const mobilePerms =
        mobile.length <= MAX_PERM_FREE ? permutations(mobile) : [mobile]
      for (const mp of mobilePerms) {
        for (const woven of weavePreservingFixed(hard, mp)) {
          candidates.push([...woven, ...freeUngeo, ...stays])
        }
      }
    }
  } else {
    // Large bands: NN seed + pairwise swaps (still respect hard order by
    // placing hard chronologically with free NN blocks between — use NN
    // on free only, hard first was the old bug; instead NN all free then
    // merge by hard times via weave of NN order only).
    const nnFree = nearestNeighborOrder(
      mobile,
      visitPointIndex,
      durations,
      startPointIdx,
    )
    if (hard.length === 0) {
      candidates.push([...nnFree, ...freeUngeo, ...stays])
      for (const swapped of twoOptNeighbors(nnFree)) {
        candidates.push([...swapped, ...freeUngeo, ...stays])
      }
    } else {
      for (const woven of weavePreservingFixed(hard, nnFree)) {
        candidates.push([...woven, ...freeUngeo, ...stays])
      }
      // Also try NN starting after each hard anchor for free-only order.
      for (const h of hard) {
        const hIdx = visitPointIndex.get(h.id) ?? startPointIdx
        const nn = nearestNeighborOrder(
          mobile,
          visitPointIndex,
          durations,
          hIdx,
        )
        for (const woven of weavePreservingFixed(hard, nn)) {
          candidates.push([...woven, ...freeUngeo, ...stays])
        }
      }
    }
  }

  // Always include legacy "hard then free NN" as a candidate for comparison.
  const legacyNn = nearestNeighborOrder(
    freeGeo,
    visitPointIndex,
    durations,
    hard.length
      ? (visitPointIndex.get(hard[hard.length - 1]!.id) ?? startPointIdx)
      : startPointIdx,
  )
  candidates.push([...hard, ...legacyNn, ...freeUngeo, ...stays])

  let bestFeasible: {
    seq: Visit[]
    ev: SequenceEval
    pairBreaks: number
  } | null = null
  let bestInfeasible: { seq: Visit[]; ev: SequenceEval } | null = null

  const seen = new Set<string>()
  for (const seq of candidates) {
    const key = seq.map((v) => v.id).join('|')
    if (seen.has(key)) continue
    seen.add(key)
    const ev = score(seq)
    const pairBreaks = countPairBreaks(seq, pairWith)
    if (ev.ok) {
      if (
        !bestFeasible ||
        pairBreaks < bestFeasible.pairBreaks ||
        (pairBreaks === bestFeasible.pairBreaks &&
          ev.totalDriveMin < bestFeasible.ev.totalDriveMin)
      ) {
        bestFeasible = { seq, ev, pairBreaks }
      }
    } else if (
      !bestInfeasible ||
      ev.conflicts.length < bestInfeasible.ev.conflicts.length ||
      (ev.conflicts.length === bestInfeasible.ev.conflicts.length &&
        ev.totalDriveMin < bestInfeasible.ev.totalDriveMin)
    ) {
      bestInfeasible = { seq, ev }
    }
  }

  if (bestFeasible) {
    return {
      ordered: bestFeasible.seq,
      feasible: true,
      conflicts: [],
      endClockMin: bestFeasible.ev.endClockMin,
      endPointIdx: bestFeasible.ev.endPointIdx,
      totalDriveMin: bestFeasible.ev.totalDriveMin,
    }
  }

  const fallback = bestInfeasible ?? {
    seq: [...hard, ...legacyNn, ...freeUngeo, ...stays],
    ev: score([...hard, ...legacyNn, ...freeUngeo, ...stays]),
  }

  const conflicts =
    fallback.ev.conflicts.length > 0
      ? fallback.ev.conflicts
      : [
          {
            timeWindow: band[0]!.timeWindow,
            visitId: band[0]!.id,
            householdLabel: householdLabel(band[0]!),
            kind: 'no_feasible_order' as const,
            detail: `No stop order fits the ${band[0]!.timeWindow} window with road travel times`,
          },
        ]

  return {
    ordered: fallback.seq,
    feasible: false,
    conflicts,
    endClockMin: fallback.ev.endClockMin,
    endPointIdx: fallback.ev.endPointIdx,
    totalDriveMin: fallback.ev.totalDriveMin,
  }
}

/** Human flash line for Generate routes conflict UX. */
export function formatRouteConflicts(
  conflicts: RouteConflict[],
  opts?: { partialLock?: boolean },
): string {
  if (conflicts.length === 0) return ''
  const byPartner = new Map<Partner, RouteConflict[]>()
  for (const c of conflicts) {
    const list = byPartner.get(c.partner) ?? []
    list.push(c)
    byPartner.set(c.partner, list)
  }
  const parts: string[] = []
  for (const [partner, list] of byPartner) {
    const first = list[0]!
    const extra =
      list.length > 1 ? ` (+${list.length - 1} more)` : ''
    parts.push(`${partner}: ${first.detail}${extra}`)
  }
  const head = opts?.partialLock
    ? 'Route conflict for remaining handlers'
    : 'Route conflict — not locked'
  return `${head}. ${parts.join(' · ')}`
}
