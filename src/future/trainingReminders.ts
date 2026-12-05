/**
 * @future UNUSED — practice / session reminder stubs.
 * No timers, push, SMS, or 10-minute nudges. Do not activate.
 */

export type FutureReminderKind = 'practice' | 'session' | 'homework'

/** @future Placeholder reminder row. */
export interface FutureTrainingReminder {
  id: string
  petId: string
  kind: FutureReminderKind
  /** Minutes after a trigger, or clock time later — unused either way */
  offsetMin?: number
  label: string
  enabled: boolean
}

const futureReminderStore: FutureTrainingReminder[] = []

/** @future Empty list; never schedules. */
export function listFutureTrainingReminders(): FutureTrainingReminder[] {
  return [...futureReminderStore]
}

/**
 * @future Hook-shaped helper. Always returns disabled/empty reminders.
 * Must not start intervals or notification permission prompts.
 */
export function useFutureTrainingReminders(_petId?: string): {
  reminders: FutureTrainingReminder[]
  ready: boolean
} {
  void _petId
  return { reminders: listFutureTrainingReminders(), ready: true }
}
