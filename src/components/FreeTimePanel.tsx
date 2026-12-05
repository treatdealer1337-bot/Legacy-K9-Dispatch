import { useEffect, useMemo, useState } from 'react'
import {
  computeDayFreeTime,
  DEFAULT_HOME_CARE_BUFFER_MIN,
  formatInterval,
  slotsForPartner,
} from '../lib/freeTime'
import {
  buildFreeTimeNotices,
  dispatchFreeTimeNotifications,
  ensureNotificationPermission,
} from '../lib/freeTimeNotify'
import {
  loadScheduleNotifyPrefs,
  saveHomeCareBufferMin,
  saveNotifySharedFree,
  saveNotifySoloFree,
  type ScheduleNotifyPrefs,
} from '../lib/schedulePrefs'
import type { DayId, Partner, Visit } from '../types'
import { DAYS } from '../utils'
import { MoreSubHead } from './MorePanel'

interface FreeTimePanelProps {
  activeWeek: number
  activeDay: DayId
  visits: Visit[]
  viewer: Partner | null
  onBack: () => void
}

/**
 * Free-time meetup planner — tucked behind More (non-core).
 */
export function FreeTimePanel({
  activeWeek,
  activeDay,
  visits,
  viewer,
  onBack,
}: FreeTimePanelProps) {
  const dayLabel = DAYS.find((d) => d.id === activeDay)?.label ?? activeDay
  const [prefs, setPrefs] = useState<ScheduleNotifyPrefs>(
    loadScheduleNotifyPrefs,
  )
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [notifyFlash, setNotifyFlash] = useState<string | null>(null)
  const [permState, setPermState] = useState<string>(() =>
    typeof Notification !== 'undefined'
      ? Notification.permission
      : 'unsupported',
  )

  const dayVisits = useMemo(
    () =>
      visits.filter(
        (v) => v.weekNumber === activeWeek && v.day === activeDay,
      ),
    [visits, activeWeek, activeDay],
  )
  const freeTime = useMemo(
    () => computeDayFreeTime(dayVisits, prefs.homeCareBufferMin),
    [dayVisits, prefs.homeCareBufferMin],
  )
  const viewerSlots = useMemo(
    () => (viewer ? slotsForPartner(freeTime, viewer) : []),
    [freeTime, viewer],
  )

  useEffect(() => {
    const notices = buildFreeTimeNotices(
      activeWeek,
      activeDay,
      freeTime,
      prefs,
    )
    const fired = dispatchFreeTimeNotifications(notices)
    if (fired.length === 0) return
    const shared = fired.filter((n) => n.kind === 'shared').length
    const solo = fired.length - shared
    const bits: string[] = []
    if (shared) bits.push(`${shared} shared free alert${shared === 1 ? '' : 's'}`)
    if (solo) bits.push(`${solo} solo free alert${solo === 1 ? '' : 's'}`)
    setNotifyFlash(`Notified: ${bits.join(' · ')}`)
  }, [activeWeek, activeDay, freeTime, prefs])

  async function enableBrowserNotifications() {
    const result = await ensureNotificationPermission()
    setPermState(result)
    if (result === 'granted') {
      setNotifyFlash('Browser notifications on for free-time alerts.')
      const notices = buildFreeTimeNotices(
        activeWeek,
        activeDay,
        freeTime,
        prefs,
      )
      dispatchFreeTimeNotifications(notices)
    } else if (result === 'denied') {
      setNotifyFlash(
        'Notifications blocked in the browser — use in-app free time below.',
      )
    } else if (result === 'unsupported') {
      setNotifyFlash('This browser does not support notifications.')
    }
  }

  return (
    <section className="more-destination" aria-label="Free time">
      <MoreSubHead title="Free time" onBack={onBack}>
        <p>
          Gaps with no claimed walks on {dayLabel}. Optional meetup alerts —
          not part of the daily field path.
        </p>
      </MoreSubHead>

      <section className="free-time" aria-label="Free time windows">
        <div className="free-time-head">
          <div>
            <p className="drive-snapshot-title">Windows · {dayLabel}</p>
            <p className="free-time-lead">
              {prefs.homeCareBufferMin} min home-care buffer on each side of a
              gap is reserved (not free).
            </p>
          </div>
          <button
            type="button"
            className="btn-ghost solid free-time-prefs-btn"
            aria-expanded={prefsOpen}
            onClick={() => setPrefsOpen((o) => !o)}
          >
            {prefsOpen ? 'Hide prefs' : 'Notify prefs'}
          </button>
        </div>

        {prefsOpen ? (
          <div
            className="free-time-prefs"
            aria-label="Free-time notification prefs"
          >
            <label className="free-time-pref">
              <span>Home-care buffer (minutes)</span>
              <input
                type="number"
                min={0}
                max={120}
                step={5}
                value={prefs.homeCareBufferMin}
                onChange={(e) => {
                  const homeCareBufferMin = saveHomeCareBufferMin(
                    Number(e.target.value) || 0,
                  )
                  setPrefs({ ...prefs, homeCareBufferMin })
                }}
              />
            </label>
            <p className="free-time-pref-hint">
              Default {DEFAULT_HOME_CARE_BUFFER_MIN} min. Stored on this device.
            </p>
            <label className="free-time-check">
              <input
                type="checkbox"
                checked={prefs.notifySharedFree}
                onChange={(e) => {
                  saveNotifySharedFree(e.target.checked)
                  setPrefs({ ...prefs, notifySharedFree: e.target.checked })
                }}
              />
              Notify when both are free
            </label>
            <label className="free-time-check">
              <input
                type="checkbox"
                checked={prefs.notifySoloFree}
                onChange={(e) => {
                  saveNotifySoloFree(e.target.checked)
                  setPrefs({ ...prefs, notifySoloFree: e.target.checked })
                }}
              />
              Notify when only one is free
            </label>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void enableBrowserNotifications()}
            >
              Enable browser notifications
            </button>
            <p className="free-time-pref-hint">Permission: {permState}.</p>
          </div>
        ) : null}

        {notifyFlash ? (
          <p className="free-time-flash" role="status">
            {notifyFlash}
          </p>
        ) : null}

        {freeTime.shared.length > 0 ? (
          <ul className="free-time-list" aria-label="Shared free windows">
            {freeTime.shared.map((slot) => (
              <li
                key={`shared-${slot.startMin}-${slot.endMin}`}
                className="free-slot shared"
              >
                <strong>Both free</strong>
                <span>{formatInterval(slot)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="free-time-empty">
            No overlapping free window today after buffers.
          </p>
        )}

        {viewer ? (
          viewerSlots.filter((s) => s.kind === 'solo').length > 0 ? (
            <ul
              className="free-time-list solo"
              aria-label={`${viewer} solo free`}
            >
              {viewerSlots
                .filter((s) => s.kind === 'solo')
                .map((slot) => (
                  <li
                    key={`solo-${slot.startMin}-${slot.endMin}`}
                    className="free-slot solo"
                  >
                    <strong>{viewer} only</strong>
                    <span>{formatInterval(slot)}</span>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="free-time-empty dim">
              No solo free gaps for {viewer} beyond shared windows.
            </p>
          )
        ) : (
          <p className="free-time-empty dim">
            Pick Chase or Christina on Today to see solo gaps.
          </p>
        )}
      </section>
    </section>
  )
}
