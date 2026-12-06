import type { AppView } from '../types'
import { MORE_APP_VIEWS } from '../types'

/** localStorage key — last K9 dispatch board page (Today / Schedule / More…). */
export const LAST_DISPATCH_VIEW_KEY = 'lk9-last-dispatch-view'

const PRIMARY_VIEWS: readonly AppView[] = ['today', 'schedule']

/** Every dispatch board view that can be restored after unlock / relaunch. */
export const RESTORABLE_DISPATCH_VIEWS: readonly AppView[] = [
  ...PRIMARY_VIEWS,
  ...MORE_APP_VIEWS,
]

function isAppView(value: string): value is AppView {
  return (RESTORABLE_DISPATCH_VIEWS as readonly string[]).includes(value)
}

/**
 * Read Chase’s last active K9 dispatch page.
 * Defaults to Today when unset or invalid. Safe if storage is blocked.
 */
export function loadLastDispatchView(fallback: AppView = 'today'): AppView {
  try {
    const raw = localStorage.getItem(LAST_DISPATCH_VIEW_KEY)
    if (raw && isAppView(raw)) return raw
  } catch {
    /* private mode / blocked storage */
  }
  return fallback
}

/**
 * Persist the active K9 dispatch page so relaunch (after staff PIN unlock)
 * restores the same board surface.
 */
export function saveLastDispatchView(view: AppView): void {
  if (!isAppView(view)) return
  try {
    localStorage.setItem(LAST_DISPATCH_VIEW_KEY, view)
  } catch {
    /* ignore */
  }
}
