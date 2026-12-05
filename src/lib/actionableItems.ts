import type { Visit } from '../types'

/**
 * Pending-approval visits for Legacy K9 dispatch.
 *
 * Real source today: board visits with status `pending` (manual/voice adds
 * awaiting confirm) or `requested` (client / non-core inserts). Approving
 * maps to `confirmVisit` → status `confirmed`.
 *
 * A fuller source later may include portal intake rows, waiver gates, or a
 * dedicated approvals table — keep this helper as the single filter so the
 * nav badge stays wired to one place.
 */
export function isPendingApproval(visit: Visit): boolean {
  return visit.status === 'pending' || visit.status === 'requested'
}

export function pendingApprovalVisits(visits: Visit[]): Visit[] {
  return visits.filter(isPendingApproval)
}
