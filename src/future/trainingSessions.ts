/**
 * @future UNUSED — training session data model + hooks.
 * Do not mount in App / ClientApp. No UX, schedules, or recording yet.
 */

export type FutureTrainingSessionStatus =
  | 'planned'
  | 'in_progress'
  | 'completed'
  | 'skipped'

/** @future Placeholder shape for a single training session. */
export interface FutureTrainingSession {
  id: string
  petId: string
  householdId?: string
  /** ISO date the session is/was for */
  scheduledFor: string
  durationMin?: number
  focus?: string
  notes?: string
  status: FutureTrainingSessionStatus
  /** Reserved for later video / audio capture — unused */
  recordingRef?: string
}

/** @future In-memory / empty store until a real backend exists. */
const futureSessionStore: FutureTrainingSession[] = []

/** @future Returns no sessions; safe to call, activates nothing. */
export function listFutureTrainingSessions(): FutureTrainingSession[] {
  return [...futureSessionStore]
}

/**
 * @future Hook-shaped helper (plain function for now — no React subscription).
 * Returns an empty list. Do not schedule reminders or open recorders from here.
 */
export function useFutureTrainingSessions(_petId?: string): {
  sessions: FutureTrainingSession[]
  ready: boolean
} {
  void _petId
  return { sessions: listFutureTrainingSessions(), ready: true }
}
