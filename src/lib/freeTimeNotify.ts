import type { DayId, Partner } from '../types'
import {
  type DayFreeTime,
  formatInterval,
  type TimeInterval,
} from './freeTime'
import {
  loadNotifiedKeys,
  markNotified,
  type ScheduleNotifyPrefs,
} from './schedulePrefs'

export interface FreeTimeNotice {
  id: string
  kind: 'shared' | 'solo'
  title: string
  body: string
  partners: Partner[]
  slot: TimeInterval
}

function slotKey(
  week: number,
  day: DayId,
  kind: string,
  slot: TimeInterval,
  who: string,
): string {
  return `w${week}|${day}|${kind}|${who}|${slot.startMin}-${slot.endMin}`
}

export function buildFreeTimeNotices(
  week: number,
  day: DayId,
  free: DayFreeTime,
  prefs: ScheduleNotifyPrefs,
): FreeTimeNotice[] {
  const notices: FreeTimeNotice[] = []

  if (prefs.notifySharedFree) {
    for (const slot of free.shared) {
      const id = slotKey(week, day, 'shared', slot, 'both')
      notices.push({
        id,
        kind: 'shared',
        title: 'Both free — meetup window',
        body: `Chase & Christina are both free ${formatInterval(slot)} (after ${free.bufferMin} min home-care buffer). Lunch, shared walk, or quick check-in?`,
        partners: ['Chase', 'Christina'],
        slot,
      })
    }
  }

  if (prefs.notifySoloFree) {
    for (const slot of free.chaseSolo) {
      const id = slotKey(week, day, 'solo', slot, 'Chase')
      notices.push({
        id,
        kind: 'solo',
        title: 'Chase free',
        body: `Chase is free ${formatInterval(slot)}; Christina is booked. Optional heads-up only.`,
        partners: ['Chase'],
        slot,
      })
    }
    for (const slot of free.christinaSolo) {
      const id = slotKey(week, day, 'solo', slot, 'Christina')
      notices.push({
        id,
        kind: 'solo',
        title: 'Christina free',
        body: `Christina is free ${formatInterval(slot)}; Chase is booked. Optional heads-up only.`,
        partners: ['Christina'],
        slot,
      })
    }
  }

  return notices
}

export async function ensureNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

/** In-session dedup so Strict Mode double-effects don't spam. */
const sessionNotified = new Set<string>()

/**
 * Fire browser notifications for new free-time windows.
 * Shared notices go to both partners (same copy on each device that
 * has the board open). Deduped per day via localStorage.
 */
export function dispatchFreeTimeNotifications(
  notices: FreeTimeNotice[],
): FreeTimeNotice[] {
  if (notices.length === 0) return []
  const already = loadNotifiedKeys()
  const fresh = notices.filter(
    (n) => !already.has(n.id) && !sessionNotified.has(n.id),
  )
  if (fresh.length === 0) return []

  const canNotify =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'

  if (!canNotify) return []

  const delivered: FreeTimeNotice[] = []
  for (const n of fresh) {
    try {
      // Shared: one notification that names both; each phone running
      // the board will surface the same meetup alert.
      new Notification(n.title, {
        body: n.body,
        tag: n.id,
        silent: false,
      })
      sessionNotified.add(n.id)
      delivered.push(n)
    } catch {
      /* ignore — some browsers block from insecure contexts */
    }
  }

  markNotified(delivered.map((n) => n.id))
  return delivered
}
