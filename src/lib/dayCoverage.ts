import type { Partner, Visit } from '../types'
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

/** Personal route: claimed by partner, ordered for the day. */
export function personalDayVisits(
  dayVisits: Visit[],
  partner: Partner,
): Visit[] {
  return sortVisits(
    dayVisits.filter(
      (v) => v.status !== 'canceled' && v.claimedBy.includes(partner),
    ),
  )
}
