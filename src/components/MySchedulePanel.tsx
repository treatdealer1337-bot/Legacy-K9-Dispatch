import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { usePressHoldReorder } from '../hooks/usePressHoldReorder'
import { isTodayInWeek } from '../data/weeks'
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
import { supabase } from '../lib/supabase'
import {
  displayUrl,
  isSecurePhotoContext,
  listVisitPhotos,
  maybeRunVisitPhotoBackup,
  photoPermissionHint,
  saveVisitPhoto,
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
  todayDay: DayId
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
    if (pet.nickname?.toLowerCase() === label) return null
    if (pet.nickname || pet.name.toLowerCase() !== label) {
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
  if (provider === 'osrm') return 'OpenStreetMap drive times'
  if (provider === 'haversine') return 'Approx drive times (maps offline)'
  return 'Drive times'
}

/**
 * Today / field day — claimed stops, complete + photos + notes, directions.
 * Export-day mode merged in (addresses always on stops). Free time / photo
 * backup live under More.
 */
export function MySchedulePanel({
  activeWeek,
  activeDay,
  todayDay,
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
  const byId = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h])),
    [directory],
  )
  const dayLabel = DAYS.find((d) => d.id === activeDay)?.label ?? activeDay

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
  const openOnBoard = dayVisits.filter(
    (v) => v.status !== 'canceled' && v.claimedBy.length === 0,
  ).length
  const [snapshot, setSnapshot] = useState<DriveLeg[]>([])
  const [snapProvider, setSnapProvider] = useState<TravelProvider | null>(
    null,
  )
  const [snapLoading, setSnapLoading] = useState(false)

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

  // Silent background backup when enabled in More
  useEffect(() => {
    void maybeRunVisitPhotoBackup(supabase)
  }, [activeDay, activeWeek])

  const remaining = useMemo(
    () => mine.filter((v) => v.status !== 'completed'),
    [mine],
  )
  const upcomingDests = remaining.slice(0, 2)
  const visibleLegs = snapshot.filter((l) => !l.sameStop)

  return (
    <section
      className="my-schedule"
      aria-label={viewer ? `${viewer}'s schedule` : 'Pick whose schedule'}
    >
      <header className="my-schedule-head">
        <div>
          <h2>Today</h2>
          <p>
            Your claimed stops for the day — complete with notes and photos,
            reorder the route, get directions. Addresses stay on each stop.
            Pick who you are each time (no default).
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
        {DAYS.map((day) => {
          const isToday = isTodayInWeek(activeWeek, day.id, todayDay)
          return (
            <button
              key={day.id}
              type="button"
              className={`day-tab${activeDay === day.id ? ' active' : ''}${isToday ? ' is-today' : ''}`}
              aria-pressed={activeDay === day.id}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => onDayChange(day.id)}
            >
              {day.label}
              {isToday ? <span className="today-dot">Today</span> : null}
            </button>
          )
        })}
      </nav>

      {!viewer ? (
        <p className="empty">
          Pick Chase or Christina above to see that person’s grabbed walks for{' '}
          {dayLabel}. Claim walks on Schedule first — nothing is assigned by
          default.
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
          </div>

          {mine.length === 0 ? (
            <p className="empty">
              Nothing grabbed for {viewer} on {dayLabel}. Use Schedule to claim
              walks when needed.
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
                          stopIndex={index + 1}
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

function PersonalVisitCard({
  visit,
  household,
  viewer,
  nextName,
  legLabel,
  fromHomeLabel,
  stopIndex,
  nested = false,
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
  stopIndex?: number
  nested?: boolean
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
      const persistable = gallery.filter(isPersistablePhotoUrl)
      const lastPersistable = persistable[persistable.length - 1]
      onSaveUpdate(visit.id, {
        comment: comment.trim() || undefined,
        photoUrl:
          lastPersistable ?? visit.handlerUpdate?.photoUrl,
        photoIds: visit.handlerUpdate?.photoIds,
        photoUrls: persistable.length
          ? persistable
          : visit.handlerUpdate?.photoUrls,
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

  async function onPhotos(files: FileList | File[] | null) {
    // Snapshot before the input clears — FileList is live and empties with value=''.
    const list = files ? Array.from(files).filter(Boolean) : []
    if (list.length === 0) return
    if (!isSecurePhotoContext()) {
      setError(
        'Photos need the Legacy K9 HTTPS app — open from the installed app or the live site.',
      )
      return
    }
    setBusy(true)
    setError(null)
    setFlash(null)
    try {
      let nextGallery = gallery
      let photoIds = [...(visit.handlerUpdate?.photoIds ?? [])]
      let lastRemoteOrLocal = visit.handlerUpdate?.photoUrl
      // Keep visit.payload lean: only remote (http) URLs go into photoUrls.
      // Local data URLs live in IndexedDB and are merged back on load.
      let persistedUrls = [
        ...(visit.handlerUpdate?.photoUrls ?? []).filter((u) =>
          isPersistablePhotoUrl(u),
        ),
      ]
      let savedCount = 0
      let lastErr: unknown = null
      for (const file of list) {
        try {
          const saved = await saveVisitPhoto(supabase, {
            visitId: visit.id,
            householdId: household.id,
            file,
            by: viewer,
          })
          const url = displayUrl(saved)
          lastRemoteOrLocal = url
          nextGallery = mergeGalleryUrls([...nextGallery, url])
          photoIds = [...photoIds, saved.id]
          if (isPersistablePhotoUrl(url)) {
            persistedUrls = mergeGalleryUrls([...persistedUrls, url])
          }
          savedCount += 1
        } catch (err) {
          lastErr = err
        }
      }
      if (savedCount === 0) throw lastErr ?? new Error('Could not save photos')
      onSaveUpdate(visit.id, {
        comment: comment.trim() || undefined,
        // Prefer a remote URL for board sync; otherwise omit bulky data URLs.
        photoUrl: isPersistablePhotoUrl(lastRemoteOrLocal)
          ? lastRemoteOrLocal
          : visit.handlerUpdate?.photoUrl,
        photoIds,
        photoUrls: persistedUrls.length
          ? persistedUrls
          : visit.handlerUpdate?.photoUrls,
        at: new Date().toISOString(),
        by: viewer,
      })
      setGallery(nextGallery)
      setGalleryOpen(true)
      setFlash(
        savedCount === 1
          ? 'Photo saved on this device.'
          : `${savedCount} photos saved on this device.`,
      )
      if (lastErr && savedCount < list.length) {
        setError(
          `Saved ${savedCount} of ${list.length}. ${photoPermissionHint(lastErr)}`,
        )
      }
    } catch (err) {
      setError(photoPermissionHint(err))
    } finally {
      setBusy(false)
    }
  }

  const petLine = nested ? null : householdPetLine(household)

  return (
    <article
      className={`personal-card ${borderClass(visit)}${done ? ' is-done' : ''}${nested ? ' is-nested' : ''}`}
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

      <p className="personal-address">{formatAddress(household)}</p>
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
              {gallery.map((src, i) => (
                <li key={`${i}-${src.length}-${src.slice(-24)}`}>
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
                  void onPhotos(file ? [file] : null)
                }}
              />
            </label>
            <label className="btn-ghost solid personal-photo-btn personal-gallery-btn">
              {busy ? 'Working…' : 'Choose from gallery'}
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                disabled={busy}
                onChange={(e) => {
                  // Copy File objects before clearing — FileList is a live
                  // reference and value='' empties it (multi-select regression).
                  const picked = e.target.files
                    ? Array.from(e.target.files)
                    : []
                  e.target.value = ''
                  void onPhotos(picked)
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

/** Remote / https URLs are safe in visit.payload; data URLs stay in IndexedDB. */
function isPersistablePhotoUrl(url: string | undefined): url is string {
  if (!url) return false
  return /^https?:\/\//i.test(url)
}
