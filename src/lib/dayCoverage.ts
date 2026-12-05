import type { Partner, Visit } from '../types'
import { sortByRouteOrder } from './routing'
import { sortVisits } from '../utils'

export interface DayCoverage {
  /** Active (non-canceled) visits on the day */
  total: number
  /** Visits with at least one handler claimed */
  assigned: number
  /** Visits still open for grab */
  unassigned: number
  /** Visits claimed by Chase */
  chase: number
  /** Visits claimed by Christina */
  christina: number
  /** Every active visit has ≥1 claim */
  fullySplit: boolean
}

/** Running coverage for the stretch / planning board day. */
export function computeDayCoverage(dayVisits: Visit[]): DayCoverage {
  const active = dayVisits.filter((v) => v.status !== 'canceled')
  let assigned = 0
  let unassigned = 0
  let chase = 0
  let christina = 0
  for (const v of active) {
    if (v.claimedBy.length === 0) {
      unassigned += 1
    } else {
      assigned += 1
    }
    if (v.claimedBy.includes('Chase')) chase += 1
    if (v.claimedBy.includes('Christina')) christina += 1
  }
  return {
    total: active.length,
    assigned,
    unassigned,
    chase,
    christina,
    fullySplit: active.length > 0 && unassigned === 0,
  }
}

export const UNASSIGNED_WALK_REMINDER =
  "somebody still needs to grab this walk, it hasn't been taken yet."

/** Personal route: claimed by partner; uses Generate-routes order when set. */
export function personalDayVisits(
  dayVisits: Visit[],
  partner: Partner,
): Visit[] {
  const mine = dayVisits.filter(
    (v) => v.status !== 'canceled' && v.claimedBy.includes(partner),
  )
  const hasRoute = mine.some((v) => v.routeOrder?.[partner] != null)
  return hasRoute ? sortByRouteOrder(mine, partner) : sortVisits(mine)
}

/** One stop or a sit stretch (shared seriesId) for personal-schedule layout. */
export type PersonalScheduleBlock =
  | { kind: 'single'; visit: Visit }
  | { kind: 'series'; seriesId: string; visits: Visit[] }

/**
 * Collapse contiguous sit visits that share a seriesId so one client
 * (e.g. Coco pet-sit series) reads as one stretch when they sit together in route
 * order. Interleaved stops stay as singles (drive order wins) but still share
 * the same household identity via naming.
 */
export function groupPersonalSchedule(visits: Visit[]): PersonalScheduleBlock[] {
  const blocks: PersonalScheduleBlock[] = []
  let i = 0
  while (i < visits.length) {
    const visit = visits[i]
    const seriesId = visit.seriesId
    if (!seriesId) {
      blocks.push({ kind: 'single', visit })
      i += 1
      continue
    }
    const group = [visit]
    let j = i + 1
    while (j < visits.length && visits[j].seriesId === seriesId) {
      group.push(visits[j])
      j += 1
    }
    if (group.length > 1) {
      blocks.push({ kind: 'series', seriesId, visits: group })
    } else {
      blocks.push({ kind: 'single', visit })
    }
    i = j
  }
  return blocks
}
