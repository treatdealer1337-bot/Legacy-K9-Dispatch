import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { usePressHoldReorder } from '../hooks/usePressHoldReorder'
import {
  UNASSIGNED_WALK_REMINDER,
  groupPersonalSchedule,
  personalDayVisits,
} from '../lib/dayCoverage'
import {
  applyPersonalReorder,
  type ManualRescheduleResult,
} from '../lib/manualReschedule'
import {
  computeDayFreeTime,
  DEFAULT_HOME_CARE_BUFFER_MIN,
  formatInterval,
  slotsForPartner,
  type DayFreeTime,
} from '../lib/freeTime'
import {
  buildFreeTimeNotices,
  dispatchFreeTimeNotifications,
  ensureNotificationPermission,
} from '../lib/freeTimeNotify'
import {
  HOME,
  HOME_ADDRESS,
  buildDriveSnapshot,
  googleMapsDirectionsUrl,
  googleMapsFromHomeUrl,
  googleMapsToHomeUrl,
  hasUsableAddress,
  type DriveLeg,
  type TravelProvider,
} from '../lib/routing'
import {
  loadScheduleNotifyPrefs,
  saveHomeCareBufferMin,
  saveNotifySharedFree,
  saveNotifySoloFree,
  type ScheduleNotifyPrefs,
} from '../lib/schedulePrefs'
import { supabase } from '../lib/supabase'
import {
  backupVisitPhotos,
  displayUrl,
  formatBackupCadenceLabel,
  isSecurePhotoContext,
  listVisitPhotos,
  loadVisitPhotoBackupPrefs,
  maybeRunVisitPhotoBackup,
  photoPermissionHint,
  saveVisitPhoto,
  saveVisitPhotoBackupCadence,
  type VisitPhotoBackupCadence,
  type VisitPhotoBackupPrefs,
  type VisitPhotoRecord,
} from '../lib/visitPhotos'
import type {
  DayId,
  HandlerVisitUpdate,
  Household,
  Partner,
  Pet,
  Visit,
} from '../types'
import { formatBookingPrice } from '../lib/earnings'
import { DAYS, TIME_WINDOWS, borderClass, formatDuration } from '../utils'
import { PriceOverrideControl } from './PriceOverrideControl'

interface MySchedulePanelProps {
  activeWeek: number
  activeDay: DayId
  directory: Household[]
  visits: Visit[]
  viewer: Partner | null
  onViewerChange: (partner: Partner | null) => void
  onDayChange: (day: DayId) => void
  onSaveUpdate: (visitId: string, update: HandlerVisitUpdate) => void
  onMarkComplete: (visitId: string) => void
  onPriceChange?: (visitId: string, price: number) => void
  onClientRateChange?: (householdId: string, price: number) => void
  onManualReschedule?: (result: ManualRescheduleResult) => void
  rescheduleFlash?: string | null
}

function formatAddress(hh: Household): string {
  const a = hh.address
  const parts = [a.line1, a.line2, a.city, a.state, a.postalCode].filter(
    (p) => p && p.trim() && p !== 'TBD',
  )
  return parts.length ? parts.join(', ') : 'Address coming soon'
}

function formatPetLabel(pet: Pet): string {
  return pet.nickname ? `${pet.name} (${pet.nickname})` : pet.name
}

function householdPetLine(household: Household): string | null {
  if (household.pets.length === 0) return null
  if (household.pets.length === 1) {
    const pet = household.pets[0]
    const label = household.name.toLowerCase()
    // Prefer display name (e.g. Coco); skip subtitle when nickname matches it
    if (pet.nickname?.toLowerCase() === label) return null
    if (
      pet.nickname ||
      pet.name.toLowerCase() !== label
    ) {
      return formatPetLabel(pet)
    }
    return null
  }
  return household.pets.map(formatPetLabel).join(' · ')
}

function galleryUrlsFromUpdate(
  update: HandlerVisitUpdate | undefined,
): string[] {
  if (!update) return []
  if (update.photoUrls && update.photoUrls.length > 0) return update.photoUrls
  return update.photoUrl ? [update.photoUrl] : []
}

function providerLabel(provider: TravelProvider | null): string {
  if (provider === 'google') return 'Google Maps drive times'
  if (provider === 'osrm') return 'Road-network drive times'
  if (provider === 'haversine') return 'Approx drive times (maps offline)'
  return 'Drive times'
}

export function MySchedulePanel({
  activeWeek,
  activeDay,
  directory,
  visits,
  viewer,
  onViewerChange,
  onDayChange,
  onSaveUpdate,
  onMarkComplete,
  onPriceChange,
  onClientRateChange,
  onManualReschedule,
  rescheduleFlash,
}: MySchedulePanelProps) {
  const [exported, setExported] = useState(false)
  const byId = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h])),
    [directory],
  )
  const dayLabel = DAYS.find((d) => d.id === activeDay)?.label ?? activeDay
  const [prefs, setPrefs] = useState<ScheduleNotifyPrefs>(
    loadScheduleNotifyPrefs,
  )
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [notifyFlash, setNotifyFlash] = useState<string | null>(null)
  const [permState, setPermState] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  )

  const dayVisits = useMemo(
    () =>
      visits.filter(
        (v) => v.weekNumber === activeWeek && v.day === activeDay,
      ),
    [visits, activeWeek, activeDay],
  )
  const mine = useMemo(
    () => (viewer ? personalDayVisits(dayVisits, viewer) : []),
    [dayVisits, viewer],
  )
  const mineIds = useMemo(() => mine.map((v) => v.id), [mine])
  const blocks = useMemo(() => groupPersonalSchedule(mine), [mine])
  const reorder = usePressHoldReorder({
    itemIds: mineIds,
    disabled: !viewer || !onManualReschedule || mine.length < 2,
    onReorder: (fromIndex, toIndex) => {
      if (!viewer || !onManualReschedule) return
      const result = applyPersonalReorder({
        ordered: mine,
        fromIndex,
        toIndex,
        partner: viewer,
        directory,
      })
      if (result) onManualReschedule(result)
    },
  })
  const freeTime = useMemo(
    () => computeDayFreeTime(dayVisits, prefs.homeCareBufferMin),
    [dayVisits, prefs.homeCareBufferMin],
  )
  const viewerSlots = useMemo(
    () => (viewer ? slotsForPartner(freeTime, viewer) : []),
    [freeTime, viewer],
  )
  const openOnBoard = dayVisits.filter(
    (v) => v.status !== 'canceled' && v.claimedBy.length === 0,
  ).length
  const [snapshot, setSnapshot] = useState<DriveLeg[]>([])
  const [snapProvider, setSnapProvider] = useState<TravelProvider | null>(
    null,
  )
  const [snapLoading, setSnapLoading] = useState(false)
  const [photoBackupPrefs, setPhotoBackupPrefs] =
    useState<VisitPhotoBackupPrefs>(() => loadVisitPhotoBackupPrefs())
  const [photoBackupOpen, setPhotoBackupOpen] = useState(false)
  const [photoBackupFlash, setPhotoBackupFlash] = useState<string | null>(null)
  const [photoBackupBusy, setPhotoBackupBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (mine.length === 0) {
      setSnapshot([])
      setSnapProvider(null)
      setSnapLoading(false)
      return
    }
    setSnapLoading(true)
    void buildDriveSnapshot(mine, directory).then(({ legs, provider }) => {
      if (cancelled) return
      setSnapshot(legs)
      setSnapProvider(provider)
      setSnapLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [mine, directory])

  const remaining = useMemo(
    () => mine.filter((v) => v.status !== 'completed'),
    [mine],
  )
  const upcomingDests = remaining.slice(0, 2)
  const visibleLegs = snapshot.filter((l) => !l.sameStop)

  useEffect(() => {
    const notices = buildFreeTimeNotices(
      activeWeek,
      activeDay,
      freeTime,
      prefs,
    )
    const fired = dispatchFreeTimeNotifications(notices)
    if (fired.length > 0) {
      const shared = fired.filter((n) => n.kind === 'shared').length
      const solo = fired.length - shared
      const bits: string[] = []
      if (shared) bits.push(`${shared} shared meetup alert${shared === 1 ? '' : 's'}`)
      if (solo) bits.push(`${solo} solo free alert${solo === 1 ? '' : 's'}`)
      setNotifyFlash(`Notified: ${bits.join(' · ')}`)
    }
  }, [activeWeek, activeDay, freeTime, prefs])

  function updatePrefs(next: ScheduleNotifyPrefs) {
    setPrefs(next)
  }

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
      setNotifyFlash('Notifications blocked in the browser — use in-app free time below.')
    } else if (result === 'unsupported') {
      setNotifyFlash('This browser does not support notifications.')
    }
  }

  useEffect(() => {
    setExported(false)
  }, [activeDay, activeWeek, viewer])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const result = await maybeRunVisitPhotoBackup(supabase)
      if (cancelled || !result.ran) return
      setPhotoBackupPrefs(loadVisitPhotoBackupPrefs())
      if (result.uploaded > 0) {
        setPhotoBackupFlash(
          `Arami backup uploaded ${result.uploaded} photo${result.uploaded === 1 ? '' : 's'} (${formatBackupCadenceLabel(photoBackupPrefs.cadence).toLowerCase()} cadence).`,
        )
      } else if (result.attempted === 0) {
        setPhotoBackupFlash(
          `Arami backup checked — nothing pending (${formatBackupCadenceLabel(photoBackupPrefs.cadence).toLowerCase()}).`,
        )
      } else if (result.failed > 0) {
        setPhotoBackupFlash(
          `Arami backup attempted ${result.attempted}; ${result.failed} still local (visit-photos storage may need the anon migration).`,
        )
      }
    })()
    return () => {
      cancelled = true
    }
  }, [photoBackupPrefs.cadence])

  async function runPhotoBackupNow() {
    setPhotoBackupBusy(true)
    setPhotoBackupFlash(null)
    try {
      const result = await backupVisitPhotos(supabase, { force: true })
      setPhotoBackupPrefs(loadVisitPhotoBackupPrefs())
      if (result.uploaded > 0) {
        setPhotoBackupFlash(
          `Backed up ${result.uploaded} photo${result.uploaded === 1 ? '' : 's'} to Arami (visit-photos).`,
        )
      } else if (result.attempted === 0) {
        setPhotoBackupFlash('All visit photos already backed up (or none saved yet).')
      } else {
        setPhotoBackupFlash(
          `Backup ran; ${result.failed} photo${result.failed === 1 ? '' : 's'} stayed local — visit-photos cloud may be closed.`,
        )
      }
    } catch (err) {
      setPhotoBackupFlash(
        err instanceof Error ? err.message : 'Arami backup failed',
      )
    } finally {
      setPhotoBackupBusy(false)
    }
  }

  function onPhotoBackupCadence(cadence: VisitPhotoBackupCadence) {
    saveVisitPhotoBackupCadence(cadence)
    setPhotoBackupPrefs(loadVisitPhotoBackupPrefs())
  }

  if (exported && viewer) {
    return (
      <ExportedScheduleView
        dayLabel={dayLabel}
        viewer={viewer}
        visits={mine}
        byId={byId}
        snapshotLabels={Object.fromEntries(
          snapshot
            .filter((leg) => !leg.sameStop && leg.toVisitId !== HOME.id)
            .map((leg) => [leg.fromVisitId, leg.label]),
        )}
        nextNames={Object.fromEntries(
          snapshot
            .filter((leg) => !leg.sameStop && leg.toVisitId !== HOME.id)
            .map((leg) => [leg.fromVisitId, leg.toName]),
        )}
        fromHomeLabel={
          snapshot.find((leg) => leg.fromVisitId === HOME.id)?.label
        }
        onClose={() => setExported(false)}
        onSaveUpdate={onSaveUpdate}
        onMarkComplete={onMarkComplete}
        onPriceChange={onPriceChange}
        onClientRateChange={onClientRateChange}
      />
    )
  }

  return (
    <section
      className="my-schedule"
      aria-label={viewer ? `${viewer}'s schedule` : 'Pick whose schedule'}
    >
      <header className="my-schedule-head">
        <div>
          <h2>My schedule</h2>
          <p>
            Grabbed walks for the day — separate from the planning board. Pick
            who you are each time (no default). Photo and comment live here
            after a walk is claimed. Sit stretches (morning / afternoon /
            evening) stay grouped as one client. Press and hold a walk, then
            drag to a new spot — route order updates; window / tight-drive
            warnings stay warn-only. Free gaps (after home-care buffer) are
            listed so you can meet up. Export day for a field pack with
            addresses and a photo gallery.
          </p>
        </div>
        <div
          className="viewer-toggle"
          role="group"
          aria-label="Whose schedule"
        >
          {(['Chase', 'Christina'] as Partner[]).map((p) => (
            <button
              key={p}
              type="button"
              className={`viewer-btn${viewer === p ? ' active' : ''}${p === 'Christina' ? ' christina' : ''}`}
              aria-pressed={viewer === p}
              onClick={() => onViewerChange(viewer === p ? null : p)}
            >
              {p}
            </button>
          ))}
        </div>
      </header>

      <nav className="day-tabs" aria-label="Schedule days">
        {DAYS.map((day) => (
          <button
            key={day.id}
            type="button"
            className={`day-tab${activeDay === day.id ? ' active' : ''}`}
            aria-pressed={activeDay === day.id}
            onClick={() => onDayChange(day.id)}
          >
            {day.label}
          </button>
        ))}
      </nav>

      <FreeTimeSection
        dayLabel={dayLabel}
        freeTime={freeTime}
        viewer={viewer}
        viewerSlots={viewerSlots}
        prefs={prefs}
        prefsOpen={prefsOpen}
        permState={permState}
        notifyFlash={notifyFlash}
        onTogglePrefs={() => setPrefsOpen((o) => !o)}
        onBufferChange={(minutes) => {
          const homeCareBufferMin = saveHomeCareBufferMin(minutes)
          updatePrefs({ ...prefs, homeCareBufferMin })
        }}
        onSharedChange={(on) => {
          saveNotifySharedFree(on)
          updatePrefs({ ...prefs, notifySharedFree: on })
        }}
        onSoloChange={(on) => {
          saveNotifySoloFree(on)
          updatePrefs({ ...prefs, notifySoloFree: on })
        }}
        onEnableNotifications={() => void enableBrowserNotifications()}
      />

      {!viewer ? (
        <p className="empty">
          Pick Chase or Christina above to see that person’s grabbed walks for{' '}
          {dayLabel}. Walks are claimed on Calendar first — nothing is assigned
          by default. Shared free windows above still show for meetup planning.
        </p>
      ) : (
        <>
          <div className="my-schedule-toolbar">
            <p className="my-schedule-lead">
              <strong>{dayLabel}</strong> · {mine.length} for {viewer}
              {openOnBoard > 0 ? (
                <>
                  {' · '}
                  <span className="my-schedule-open-hint">
                    {openOnBoard} still open on the board —{' '}
                    {UNASSIGNED_WALK_REMINDER}
                  </span>
                </>
              ) : null}
            </p>
            <div className="my-schedule-toolbar-actions">
              <button
                type="button"
                className="btn-ghost solid"
                aria-expanded={photoBackupOpen}
                onClick={() => setPhotoBackupOpen((o) => !o)}
              >
                {photoBackupOpen ? 'Hide photo backup' : 'Photo backup'}
              </button>
              <button
                type="button"
                className="btn-primary export-day-btn"
                disabled={mine.length === 0}
                onClick={() => setExported(true)}
              >
                Export day
              </button>
            </div>
          </div>

          {photoBackupOpen ? (
            <div
              className="visit-photo-backup-prefs"
              aria-label="Visit photo Arami backup"
            >
              <p className="free-time-pref-hint">
                Take photo and Choose from gallery stay on this phone
                (IndexedDB) only. Arami sync uploads to the{' '}
                <code>visit-photos</code> directory on the cadence below — not
                the portal <code>pet-photos</code> library, and not on each
                capture.
              </p>
              <label className="free-time-pref">
                <span>Arami backup cadence</span>
                <select
                  value={photoBackupPrefs.cadence}
                  onChange={(e) =>
                    onPhotoBackupCadence(
                      e.target.value as VisitPhotoBackupCadence,
                    )
                  }
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </label>
              <p className="free-time-pref-hint">
                Stored on this device (
                <code>lk9-visit-photo-backup-cadence</code>
                ). Last run:{' '}
                {photoBackupPrefs.lastBackupAt
                  ? new Date(photoBackupPrefs.lastBackupAt).toLocaleString(
                      undefined,
                      { timeZone: 'America/New_York' },
                    ) + ' ET'
                  : 'never'}
                .
              </p>
              <button
                type="button"
                className="btn-primary"
                disabled={photoBackupBusy}
                onClick={() => void runPhotoBackupNow()}
              >
                {photoBackupBusy ? 'Backing up…' : 'Backup now'}
              </button>
              {photoBackupFlash ? (
                <p className="personal-flash" role="status">
                  {photoBackupFlash}
                </p>
              ) : null}
            </div>
          ) : photoBackupFlash ? (
            <p className="personal-flash" role="status">
              {photoBackupFlash}
            </p>
          ) : null}

          {mine.length === 0 ? (
            <p className="empty">
              Nothing grabbed for {viewer} on {dayLabel}. Open calendar gaps
              count as free time (minus the {prefs.homeCareBufferMin}-min
              home-care buffer). Use Calendar to claim walks when needed.
            </p>
          ) : (
            <>
              {snapLoading ? (
                <p className="drive-snapshot-title">Loading drive times…</p>
              ) : visibleLegs.length > 0 ? (
                <div className="drive-snapshot" aria-label="Drive times">
                  <p className="drive-snapshot-title">
                    {providerLabel(snapProvider)}
                  </p>
                  <ul>
                    {visibleLegs.map((leg) => (
                      <li key={`${leg.fromVisitId}-${leg.toVisitId}`}>
                        <span>
                          {leg.fromName} → {leg.toName}
                        </span>
                        <strong>{leg.label}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="upcoming-dirs">
                <p className="drive-snapshot-title">
                  {upcomingDests.length > 0
                    ? `Get directions (next ${upcomingDests.length})`
                    : 'Directions'}
                </p>
                <div className="upcoming-dirs-actions">
                  {upcomingDests.map((visit, i) => {
                    const hh = byId[visit.householdId]
                    if (!hh || !hasUsableAddress(hh)) {
                      return (
                        <span key={visit.id} className="dir-disabled">
                          {i === 0 ? 'Next' : 'Then'}: address needed
                        </span>
                      )
                    }
                    const href = googleMapsDirectionsUrl(hh)
                    if (!href) return null
                    return (
                      <a
                        key={visit.id}
                        className="btn-primary dir-link"
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {i === 0 ? 'Get directions' : 'Then'} · {hh.name}
                      </a>
                    )
                  })}
                  {(() => {
                    const firstUp = upcomingDests[0]
                    const firstHh = firstUp
                      ? byId[firstUp.householdId]
                      : undefined
                    const fromHome =
                      firstHh && hasUsableAddress(firstHh)
                        ? googleMapsFromHomeUrl(firstHh)
                        : null
                    if (!fromHome || !firstHh) return null
                    const isDayStart =
                      remaining.length === mine.length &&
                      remaining[0]?.id === firstUp?.id
                    if (!isDayStart) return null
                    return (
                      <a
                        className="btn-ghost solid dir-link"
                        href={fromHome}
                        target="_blank"
                        rel="noreferrer"
                        title={`From ${HOME_ADDRESS}`}
                      >
                        From Home · {firstHh.name}
                      </a>
                    )
                  })()}
                  <a
                    className="btn-ghost solid dir-link"
                    href={googleMapsToHomeUrl()}
                    target="_blank"
                    rel="noreferrer"
                    title={HOME_ADDRESS}
                  >
                    Home
                  </a>
                </div>
                <p className="dir-hint">
                  Get directions uses your phone GPS. From Home starts at{' '}
                  {HOME.name} ({HOME.line1}). Home opens the return trip.
                </p>
              </div>

              {rescheduleFlash ? (
                <p className="reschedule-flash" role="status">
                  {rescheduleFlash}
                </p>
              ) : null}
              {reorder.draggingId || reorder.armed ? (
                <p className="reschedule-hint is-live" aria-live="polite">
                  {reorder.draggingId
                    ? 'Drag to a new stop — release to lock order'
                    : 'Hold a moment longer…'}
                </p>
              ) : mine.length > 1 ? (
                <p className="reschedule-hint">
                  Press and hold a walk, then drag to reschedule. Scroll still
                  works until the hold catches.
                </p>
              ) : null}

              <ol
                className={`my-schedule-list ${reorder.listClassName}`}
                aria-label={`${viewer}'s stops — press and hold to reorder`}
              >
                {blocks.map((block) => {
                  if (block.kind === 'single') {
                    const visit = block.visit
                    const index = mine.findIndex((v) => v.id === visit.id)
                    const household = byId[visit.householdId]
                    if (!household || index < 0) return null
                    const leg = snapshot.find(
                      (l) =>
                        l.fromVisitId === visit.id &&
                        l.toVisitId !== HOME.id &&
                        !l.sameStop,
                    )
                    const returnLeg =
                      index === mine.length - 1
                        ? snapshot.find(
                            (l) =>
                              l.fromVisitId === visit.id &&
                              l.toVisitId === HOME.id,
                          )
                        : undefined
                    const fromHome =
                      index === 0
                        ? snapshot.find((l) => l.fromVisitId === HOME.id)
                        : undefined
                    const itemProps = reorder.getItemProps(visit.id, index)
                    return (
                      <li key={visit.id} {...itemProps}>
                        <PersonalVisitCard
                          visit={visit}
                          household={household}
                          viewer={viewer}
                          legLabel={leg?.label ?? returnLeg?.label}
                          nextName={leg?.toName ?? returnLeg?.toName}
                          fromHomeLabel={fromHome?.label}
                          showAddress
                          onSaveUpdate={onSaveUpdate}
                          onMarkComplete={onMarkComplete}
                          onPriceChange={onPriceChange}
                          onClientRateChange={onClientRateChange}
                        />
                      </li>
                    )
                  }

                  const household = byId[block.visits[0]?.householdId]
                  if (!household) return null
                  const petLine = householdPetLine(household)
                  const windows = block.visits
                    .map(
                      (v) =>
                        TIME_WINDOWS.find((w) => w.id === v.timeWindow)
                          ?.label ?? v.timeWindow,
                    )
                    .join(' · ')
                  return (
                    <li key={block.seriesId} className="personal-series">
                      <header className="personal-series-head">
                        <div>
                          <p className="personal-window">
                            Sit stretch · {windows}
                          </p>
                          <h3>{household.name}</h3>
                          {petLine ? (
                            <p className="pet-list">{petLine}</p>
                          ) : null}
                        </div>
                        <p className="personal-series-count">
                          {block.visits.length} visits · one client
                        </p>
                      </header>
                      <p className="personal-address">
                        {formatAddress(household)}
                      </p>
                      <ol className="personal-series-list">
                        {block.visits.map((visit) => {
                          const index = mine.findIndex((v) => v.id === visit.id)
                          if (index < 0) return null
                          const leg = snapshot.find(
                            (l) =>
                              l.fromVisitId === visit.id &&
                              l.toVisitId !== HOME.id &&
                              !l.sameStop,
                          )
                          const returnLeg =
                            index === mine.length - 1
                              ? snapshot.find(
                                  (l) =>
                                    l.fromVisitId === visit.id &&
                                    l.toVisitId === HOME.id,
                                )
                              : undefined
                          const fromHome =
                            index === 0
                              ? snapshot.find((l) => l.fromVisitId === HOME.id)
                              : undefined
                          const itemProps = reorder.getItemProps(
                            visit.id,
                            index,
                          )
                          return (
                            <li key={visit.id} {...itemProps}>
                              <PersonalVisitCard
                                visit={visit}
                                household={household}
                                viewer={viewer}
                                legLabel={leg?.label ?? returnLeg?.label}
                                nextName={leg?.toName ?? returnLeg?.toName}
                                fromHomeLabel={fromHome?.label}
                                nested
                                onSaveUpdate={onSaveUpdate}
                                onMarkComplete={onMarkComplete}
                                onPriceChange={onPriceChange}
                                onClientRateChange={onClientRateChange}
                              />
                            </li>
                          )
                        })}
                      </ol>
                    </li>
                  )
                })}
              </ol>
            </>
          )}
        </>
      )}
    </section>
  )
}

function FreeTimeSection({
  dayLabel,
  freeTime,
  viewer,
  viewerSlots,
  prefs,
  prefsOpen,
  permState,
  notifyFlash,
  onTogglePrefs,
  onBufferChange,
  onSharedChange,
  onSoloChange,
  onEnableNotifications,
}: {
  dayLabel: string
  freeTime: DayFreeTime
  viewer: Partner | null
  viewerSlots: ReturnType<typeof slotsForPartner>
  prefs: ScheduleNotifyPrefs
  prefsOpen: boolean
  permState: string
  notifyFlash: string | null
  onTogglePrefs: () => void
  onBufferChange: (minutes: number) => void
  onSharedChange: (on: boolean) => void
  onSoloChange: (on: boolean) => void
  onEnableNotifications: () => void
}) {
  return (
    <section className="free-time" aria-label="Free time">
      <div className="free-time-head">
        <div>
          <p className="drive-snapshot-title">Free time · {dayLabel}</p>
          <p className="free-time-lead">
            Gaps with no claimed client walks. {prefs.homeCareBufferMin} min
            home-care buffer on each side of a gap is reserved (not free) so
            you can get home to your own dogs.
          </p>
        </div>
        <button
          type="button"
          className="btn-ghost solid free-time-prefs-btn"
          aria-expanded={prefsOpen}
          onClick={onTogglePrefs}
        >
          {prefsOpen ? 'Hide prefs' : 'Notify prefs'}
        </button>
      </div>

      {prefsOpen ? (
        <div className="free-time-prefs" aria-label="Free-time notification prefs">
          <label className="free-time-pref">
            <span>Home-care buffer (minutes)</span>
            <input
              type="number"
              min={0}
              max={120}
              step={5}
              value={prefs.homeCareBufferMin}
              onChange={(e) => onBufferChange(Number(e.target.value) || 0)}
            />
          </label>
          <p className="free-time-pref-hint">
            Default {DEFAULT_HOME_CARE_BUFFER_MIN} min. Stored on this device (
            <code>lk9-home-care-buffer-min</code>).
          </p>
          <label className="free-time-check">
            <input
              type="checkbox"
              checked={prefs.notifySharedFree}
              onChange={(e) => onSharedChange(e.target.checked)}
            />
            Notify when both are free (default on)
          </label>
          <label className="free-time-check">
            <input
              type="checkbox"
              checked={prefs.notifySoloFree}
              onChange={(e) => onSoloChange(e.target.checked)}
            />
            Optional: notify when only one is free (default off)
          </label>
          <button
            type="button"
            className="btn-primary"
            onClick={onEnableNotifications}
          >
            Enable browser notifications
          </button>
          <p className="free-time-pref-hint">
            Permission: {permState}. Shared alerts name both partners so each
            phone running the board gets the meetup ping. No push server yet —
            alerts fire while the app is open (and via the Notification API
            when granted).
          </p>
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
            <li key={`shared-${slot.startMin}-${slot.endMin}`} className="free-slot shared">
              <strong>Both free</strong>
              <span>{formatInterval(slot)}</span>
              <em>Lunch · shared walk · check-in</em>
            </li>
          ))}
        </ul>
      ) : (
        <p className="free-time-empty">No overlapping free window today after buffers.</p>
      )}

      {viewer ? (
        viewerSlots.filter((s) => s.kind === 'solo').length > 0 ? (
          <ul className="free-time-list solo" aria-label={`${viewer} solo free`}>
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
      ) : null}
    </section>
  )
}

function ExportedScheduleView({
  dayLabel,
  viewer,
  visits,
  byId,
  snapshotLabels,
  nextNames,
  fromHomeLabel,
  onClose,
  onSaveUpdate,
  onMarkComplete,
  onPriceChange,
  onClientRateChange,
}: {
  dayLabel: string
  viewer: Partner
  visits: Visit[]
  byId: Record<string, Household>
  snapshotLabels: Record<string, string | undefined>
  nextNames: Record<string, string | undefined>
  fromHomeLabel?: string
  onClose: () => void
  onSaveUpdate: (visitId: string, update: HandlerVisitUpdate) => void
  onMarkComplete: (visitId: string) => void
  onPriceChange?: (visitId: string, price: number) => void
  onClientRateChange?: (householdId: string, price: number) => void
}) {
  return (
    <section
      className="exported-schedule"
      aria-label={`Exported K9 schedule · ${viewer} · ${dayLabel}`}
    >
      <header className="exported-schedule-head">
        <div>
          <p className="eyebrow">Exported K9 day</p>
          <h2>
            {viewer} · {dayLabel}
          </h2>
          <p>
            Field pack on this Legacy K9 app (HTTPS). Take photo or Choose
            from gallery — both stay on this device until Arami backup.
            Open each stop’s gallery here. Addresses stay on dispatch — not
            the client portal.
          </p>
        </div>
        <button type="button" className="btn-ghost solid" onClick={onClose}>
          Back to My schedule
        </button>
      </header>

      {!isSecurePhotoContext() ? (
        <p className="personal-error" role="alert">
          Camera and photo save need a secure Legacy K9 page. Open this day from
          the installed app or https://legacy-k9-dispatch.vercel.app — not a
          downloaded file.
        </p>
      ) : null}

      <ol className="my-schedule-list exported-list">
        {visits.map((visit, index) => {
          const household = byId[visit.householdId]
          if (!household) return null
          return (
            <li key={visit.id}>
              <PersonalVisitCard
                visit={visit}
                household={household}
                viewer={viewer}
                legLabel={snapshotLabels[visit.id]}
                nextName={nextNames[visit.id]}
                fromHomeLabel={index === 0 ? fromHomeLabel : undefined}
                showAddress
                stopIndex={index + 1}
                exported
                onSaveUpdate={onSaveUpdate}
                onMarkComplete={onMarkComplete}
                onPriceChange={onPriceChange}
                onClientRateChange={onClientRateChange}
              />
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function PersonalVisitCard({
  visit,
  household,
  viewer,
  nextName,
  legLabel,
  fromHomeLabel,
  showAddress,
  stopIndex,
  nested = false,
  exported = false,
  onSaveUpdate,
  onMarkComplete,
  onPriceChange,
  onClientRateChange,
}: {
  visit: Visit
  household: Household
  viewer: Partner
  nextName?: string
  legLabel?: string
  fromHomeLabel?: string
  showAddress?: boolean
  stopIndex?: number
  nested?: boolean
  exported?: boolean
  onSaveUpdate: (visitId: string, update: HandlerVisitUpdate) => void
  onMarkComplete: (visitId: string) => void
  onPriceChange?: (visitId: string, price: number) => void
  onClientRateChange?: (householdId: string, price: number) => void
}) {
  const [comment, setComment] = useState(visit.handlerUpdate?.comment ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [gallery, setGallery] = useState<string[]>(() =>
    galleryUrlsFromUpdate(visit.handlerUpdate),
  )
  const [galleryOpen, setGalleryOpen] = useState(false)
  const done = visit.status === 'completed'
  const windowLabel =
    TIME_WINDOWS.find((w) => w.id === visit.timeWindow)?.label ??
    visit.timeWindow

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const local = await listVisitPhotos(visit.id)
      if (cancelled) return
      const fromUpdate = galleryUrlsFromUpdate(visit.handlerUpdate)
      const merged = mergeGalleryUrls([
        ...fromUpdate,
        ...local.map((p: VisitPhotoRecord) => displayUrl(p)),
      ])
      setGallery(merged)
    })()
    return () => {
      cancelled = true
    }
  }, [visit.id, visit.handlerUpdate])

  async function saveComment(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      onSaveUpdate(visit.id, {
        comment: comment.trim() || undefined,
        photoUrl: gallery[gallery.length - 1] ?? visit.handlerUpdate?.photoUrl,
        photoIds: visit.handlerUpdate?.photoIds,
        photoUrls: gallery.length ? gallery : visit.handlerUpdate?.photoUrls,
        at: new Date().toISOString(),
        by: viewer,
      })
      setFlash('Comment saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  async function onPhoto(file: File | null) {
    if (!file) return
    if (!isSecurePhotoContext()) {
      setError(
        'Photos need the Legacy K9 HTTPS app. Use Export day in the app — not a downloaded file.',
      )
      return
    }
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      const saved = await saveVisitPhoto(supabase, {
        visitId: visit.id,
        householdId: household.id,
        file,
        by: viewer,
      })
      const url = displayUrl(saved)
      const nextGallery = mergeGalleryUrls([...gallery, url])
      const photoIds = [
        ...(visit.handlerUpdate?.photoIds ?? []),
        saved.id,
      ]
      onSaveUpdate(visit.id, {
        comment: comment.trim() || undefined,
        photoUrl: url,
        photoIds,
        photoUrls: nextGallery,
        at: new Date().toISOString(),
        by: viewer,
      })
      setGallery(nextGallery)
      setGalleryOpen(true)
      setFlash(
        'Photo saved on this device gallery. Arami / visit-photos backup runs on your cadence (Photo backup prefs) — not on capture.',
      )
    } catch (err) {
      setError(photoPermissionHint(err))
    } finally {
      setBusy(false)
    }
  }

  const petLine = nested ? null : householdPetLine(household)

  return (
    <article
      className={`personal-card ${borderClass(visit)}${done ? ' is-done' : ''}${nested ? ' is-nested' : ''}${exported ? ' exported-card' : ''}`}
    >
      <div className="personal-card-top">
        <div>
          <p className="personal-window">
            {stopIndex != null ? `Stop ${stopIndex} · ` : null}
            {windowLabel}
            {visit.hardTime ? ` · ${visit.hardTime}` : ''}
            {' · '}
            {formatDuration(visit.durationMin)}
          </p>
          {nested ? null : <h3>{household.name}</h3>}
          {petLine ? <p className="pet-list">{petLine}</p> : null}
          {!petLine && !nested && household.pets.length > 1 ? (
            <p className="pet-list">
              {household.pets.map(formatPetLabel).join(' · ')}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className={`check-btn${done ? ' checked' : ''}`}
          aria-label={done ? 'Completed' : 'Mark complete'}
          disabled={done}
          onClick={() => onMarkComplete(visit.id)}
        >
          {done ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
        </button>
      </div>

      {showAddress ? (
        <p className="personal-address">{formatAddress(household)}</p>
      ) : null}
      {onPriceChange ? (
        <div className="job-price">
          <PriceOverrideControl
            compact
            label="Booking price"
            amount={visit.price}
            status={visit.priceStatus ?? 'tbd'}
            onSave={(price) => onPriceChange(visit.id, price)}
            onSaveAsClientRate={
              onClientRateChange
                ? (price) => onClientRateChange(household.id, price)
                : undefined
            }
          />
        </div>
      ) : (
        <p className="personal-price">{formatBookingPrice(visit)}</p>
      )}
      {fromHomeLabel ? (
        <p className="personal-drive">From Home · {fromHomeLabel}</p>
      ) : null}
      <p className="personal-drive">
        {nextName
          ? `Next up: ${nextName}${legLabel ? ` · ${legLabel}` : ''}`
          : 'Last stop for this stretch'}
      </p>

      {gallery.length > 0 ? (
        <div className="visit-photo-gallery" aria-label="Visit photo gallery">
          <div className="visit-photo-gallery-head">
            <p className="drive-snapshot-title">
              Gallery · {gallery.length} photo{gallery.length === 1 ? '' : 's'}
            </p>
            <button
              type="button"
              className="btn-ghost solid"
              onClick={() => setGalleryOpen((o) => !o)}
            >
              {galleryOpen ? 'Hide gallery' : 'View gallery'}
            </button>
          </div>
          {galleryOpen ? (
            <ul className="visit-photo-grid">
              {gallery.map((src) => (
                <li key={src.slice(0, 64)}>
                  <img src={src} alt={`Care photo for ${household.name}`} />
                </li>
              ))}
            </ul>
          ) : (
            <img
              className="personal-photo"
              src={gallery[gallery.length - 1]}
              alt={`Care photo for ${household.name}`}
            />
          )}
        </div>
      ) : null}

      <form className="personal-update" onSubmit={(e) => void saveComment(e)}>
        <label className="field">
          <span>Comment for this visit</span>
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Quick note for the client / yourself…"
          />
        </label>
        <div className="personal-update-actions">
          <div
            className="personal-photo-actions"
            role="group"
            aria-label="Add visit photo"
          >
            <label className="btn-ghost solid personal-photo-btn">
              {busy ? 'Working…' : 'Take photo'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  e.target.value = ''
                  void onPhoto(file)
                }}
              />
            </label>
            <label className="btn-ghost solid personal-photo-btn personal-gallery-btn">
              {busy ? 'Working…' : 'Choose from gallery'}
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  e.target.value = ''
                  void onPhoto(file)
                }}
              />
            </label>
          </div>
          <button type="submit" className="btn-primary" disabled={busy}>
            Save comment
          </button>
        </div>
      </form>
      {flash ? <p className="personal-flash">{flash}</p> : null}
      {error ? (
        <p className="personal-error" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  )
}

function mergeGalleryUrls(urls: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const url of urls) {
    if (!url || seen.has(url)) continue
    seen.add(url)
    out.push(url)
  }
  return out
}
