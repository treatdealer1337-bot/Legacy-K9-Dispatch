/**
 * @future UNUSED — habit / progress tracking stubs.
 * No streaks, tokens, leaderboards, or gamified economy.
 */

/** @future Aggregate progress for one pet (placeholder). */
export interface FutureTrainingProgress {
  petId: string
  sessionsCompleted: number
  /** Intentionally unused — reserved for a later consistency metric */
  consistencyScore?: number
  lastSessionAt?: string
  notes?: string
}

const futureProgressByPet = new Map<string, FutureTrainingProgress>()

/** @future Empty / zeroed progress. */
export function getFutureTrainingProgress(
  petId: string,
): FutureTrainingProgress {
  return (
    futureProgressByPet.get(petId) ?? {
      petId,
      sessionsCompleted: 0,
    }
  )
}

/**
 * @future Hook-shaped helper. Returns zero progress; activates no games.
 */
export function useFutureTrainingProgress(petId: string): {
  progress: FutureTrainingProgress
  ready: boolean
} {
  return { progress: getFutureTrainingProgress(petId), ready: true }
}
