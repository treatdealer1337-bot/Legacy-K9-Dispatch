import { DEFAULT_HOME_CARE_BUFFER_MIN } from './freeTime'

const BUFFER_KEY = 'lk9-home-care-buffer-min'
const SOLO_KEY = 'lk9-notify-solo-free'
const SHARED_KEY = 'lk9-notify-shared-free'
const NOTIFIED_KEY = 'lk9-free-time-notified'

export interface ScheduleNotifyPrefs {
  /** Minutes reserved after/before client work for home + own dogs. */
  homeCareBufferMin: number
  /** Notify when both Chase and Christina are free (default on). */
  notifySharedFree: boolean
  /** Optional: notify when only one partner is free (default off). */
  notifySoloFree: boolean
}

export const DEFAULT_SCHEDULE_NOTIFY_PREFS: ScheduleNotifyPrefs = {
  homeCareBufferMin: DEFAULT_HOME_CARE_BUFFER_MIN,
  notifySharedFree: true,
  notifySoloFree: false,
}

function readBool(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key)
    if (raw === '1' || raw === 'true') return true
    if (raw === '0' || raw === 'false') return false
  } catch {
    /* ignore */
  }
  return fallback
}

function writeBool(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? '1' : '0')
  } catch {
    /* ignore */
  }
}

export function loadScheduleNotifyPrefs(): ScheduleNotifyPrefs {
  let homeCareBufferMin = DEFAULT_HOME_CARE_BUFFER_MIN
  try {
    const raw = localStorage.getItem(BUFFER_KEY)
    if (raw != null) {
      const n = Number(raw)
      if (Number.isFinite(n) && n >= 0 && n <= 120) {
        homeCareBufferMin = Math.round(n)
      }
    }
  } catch {
    /* ignore */
  }
  return {
    homeCareBufferMin,
    notifySharedFree: readBool(
      SHARED_KEY,
      DEFAULT_SCHEDULE_NOTIFY_PREFS.notifySharedFree,
    ),
    notifySoloFree: readBool(
      SOLO_KEY,
      DEFAULT_SCHEDULE_NOTIFY_PREFS.notifySoloFree,
    ),
  }
}

export function saveHomeCareBufferMin(minutes: number) {
  const n = Math.max(0, Math.min(120, Math.round(minutes)))
  try {
    localStorage.setItem(BUFFER_KEY, String(n))
  } catch {
    /* ignore */
  }
  return n
}

export function saveNotifySharedFree(on: boolean) {
  writeBool(SHARED_KEY, on)
}

export function saveNotifySoloFree(on: boolean) {
  writeBool(SOLO_KEY, on)
}

/** Dedup map: notification key → ISO day stamped. */
export function loadNotifiedKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as Record<string, string>
    const today = new Date().toISOString().slice(0, 10)
    const keep: Record<string, string> = {}
    for (const [k, day] of Object.entries(parsed)) {
      if (day === today) keep[k] = day
    }
    if (Object.keys(keep).length !== Object.keys(parsed).length) {
      localStorage.setItem(NOTIFIED_KEY, JSON.stringify(keep))
    }
    return new Set(Object.keys(keep))
  } catch {
    return new Set()
  }
}

export function markNotified(keys: string[]) {
  if (keys.length === 0) return
  try {
    const today = new Date().toISOString().slice(0, 10)
    const raw = localStorage.getItem(NOTIFIED_KEY)
    const parsed = (raw ? JSON.parse(raw) : {}) as Record<string, string>
    for (const k of keys) parsed[k] = today
    // Drop other days
    for (const [k, day] of Object.entries(parsed)) {
      if (day !== today) delete parsed[k]
    }
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(parsed))
  } catch {
    /* ignore */
  }
}
