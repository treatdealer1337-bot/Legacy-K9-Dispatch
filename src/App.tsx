import { useEffect, useMemo, useRef, useState } from 'react'
import { ActionableItemsPanel } from './components/ActionableItemsPanel'
import { AddVisitSheet } from './components/AddVisitSheet'
import { PendingPortalDetailPanel } from './components/PendingPortalDetailPanel'
import { DayCoverageBar } from './components/DayCoverageBar'
import { DirectoryPanel } from './components/DirectoryPanel'
import { DispatchDayList } from './components/DispatchDayList'
import { DispatchSearch } from './components/DispatchSearch'
import { EarningsWorkspace } from './components/EarningsWorkspace'
import { FreeTimePanel } from './components/FreeTimePanel'
import { GenerateRoutesBar } from './components/GenerateRoutesBar'
import { HistoryPanel } from './components/HistoryPanel'
import { LibraryPanel } from './components/LibraryPanel'
import { MorePanel, MoreSubHead } from './components/MorePanel'
import { PortalInvitesPanel } from './components/PortalInvitesPanel'
import { PortalMessagingPanel } from './components/PortalMessagingPanel'
import { MySchedulePanel } from './components/MySchedulePanel'
import { PhotoBackupPanel } from './components/PhotoBackupPanel'
import { SchedulePendingStrip } from './components/SchedulePendingStrip'
import { VoiceBar } from './components/VoiceBar'
import { WeekNav } from './components/WeekNav'
import type { ManualRescheduleResult } from './lib/manualReschedule'
import {
  CURRENT_WEEK,
  getEasternDateKey,
  getTodayDay,
  isTodayInWeek,
  msUntilNextEasternMidnight,
  weekLabel,
} from './data/weeks'
import {
  type ActionableItem,
  resolveActionableList,
} from './lib/actionableItems'
import { computeDayCoverage } from './lib/dayCoverage'
import {
  fetchRequestedPortalBookings,
  setPortalBookingStatus,
  type StaffPortalBooking,
} from './lib/portalBookings'
import {
  fetchStaffPortalClientDetail,
  type StaffPortalClientDetail,
} from './lib/portalClientDetail'
import {
  loadLastDispatchView,
  saveLastDispatchView,
} from './lib/lastDispatchRoute'
import { listStaffPortalConversations } from './lib/portalMessaging'
import { ensureStaffAuthSession } from './lib/staffPin'
import { directory as seedDirectory } from './data/directory'
import {
  deleteVisit as deleteVisitRemote,
  insertChangeLog,
  loadBoard,
  subscribeBoard,
  upsertHousehold,
  upsertVisit,
} from './lib/db'
import type { PortalServiceId } from './client/services'
import {
  inheritVisitPrice,
  rateCardLabel,
  serviceIdForDispatch,
  withClientServiceRate,
} from './lib/clientRates'
import { driveMinutesByVisitId } from './lib/earnings'
import { loadIncomeFoundationOntoDirectory } from './lib/incomeCsv/loadFoundation'
import type { RateCardLookup } from './lib/taxExport'
import { incompleteRateCard } from './lib/taxExport'
import {
  HOME,
  buildDriveSnapshot,
  formatRouteConflicts,
  optimizeHandlerRoute,
  withRouteOrder,
} from './lib/routing'
import type { RouteConflict, TravelProvider } from './lib/routing'
import {
  missingHardWindowSlotVisits,
  missingRecurringWeekVisits,
  NEXT_WEEK,
} from './lib/walkWindows'
import type {
  AppView,
  ChangeLogEntry,
  ChangeSource,
  DayId,
  HandlerVisitUpdate,
  Household,
  NewVisitInput,
  Partner,
  Visit,
  VoiceProposal,
} from './types'
import { MORE_APP_VIEWS } from './types'
import {
  DAYS,
  checkLogistics,
  createId,
  parseVoiceCommand,
  resolveDuration,
  sortVisits,
} from './utils'

const VIEWER_KEY = 'lk9-schedule-viewer'

/** No default assignee — handler picks Chase or Christina each time. */
function loadViewer(): Partner | null {
  try {
    const raw = localStorage.getItem(VIEWER_KEY)
    if (raw === 'Christina' || raw === 'Chase') return raw
  } catch {
    /* ignore */
  }
  return null
}

/** True when live hh-coco still carries the wrong Mali / Cocoa labels. */
function needsCocoIdentityFix(h: Household): boolean {
  if (h.id !== 'hh-coco') return false
  const pet = h.pets[0]
  return (
    h.name === 'Mali' ||
    h.ownerName === 'Mali' ||
    h.contactName === 'Mali' ||
    pet?.nickname === 'Cocoa' ||
    (pet?.name === 'Coconut' && pet?.nickname !== 'Coco')
  )
}

/** Copy hard walkWindows / route pairs from seed onto live household payloads. */
function mergeSeedWalkWindows(dir: Household[]): Household[] {
  const seedById = Object.fromEntries(seedDirectory.map((h) => [h.id, h]))
  const merged = dir.map((h) => {
    const seed = seedById[h.id]
    if (!seed) return h
    // Undo mistaken Mali / Cocoa rename on pet-sit Coco (keep visit id hh-coco)
    if (needsCocoIdentityFix(h) && seed.id === 'hh-coco') {
      return {
        ...h,
        name: seed.name,
        pets: seed.pets,
        ownerName: seed.ownerName,
        contactName: seed.contactName,
        notes: seed.notes,
        defaultService: seed.defaultService,
        recurringSlots: seed.recurringSlots ?? h.recurringSlots,
        walkWindows: seed.walkWindows ?? h.walkWindows,
        routePairWithHouseholdId:
          seed.routePairWithHouseholdId ?? h.routePairWithHouseholdId,
      }
    }
    if (!seed.walkWindows && !seed.routePairWithHouseholdId) return h
    return {
      ...h,
      walkWindows: seed.walkWindows ?? h.walkWindows,
      routePairWithHouseholdId:
        seed.routePairWithHouseholdId ?? h.routePairWithHouseholdId,
      recurringSlots: seed.recurringSlots ?? h.recurringSlots,
      notes:
        h.notes?.includes('hard daily walk') ||
        h.notes?.includes('Hard window') ||
        h.notes?.includes('Occasional — three walks')
          ? h.notes
          : seed.notes || h.notes,
    }
  })
  // Ensure seed-only households (occasional Coco) exist on the live board
  for (const seed of seedDirectory) {
    if (merged.some((h) => h.id === seed.id)) continue
    if (!seed.walkWindows && !seed.routePairWithHouseholdId) continue
    merged.push(seed)
  }
  return merged
}

function ensureWeekVisits(
  dir: Household[],
  current: Visit[],
  weekNumber: number,
): { visits: Visit[]; added: Visit[] } {
  const added = missingRecurringWeekVisits(dir, current, weekNumber)
  if (added.length === 0) return { visits: current, added }
  return { visits: [...current, ...added], added }
}

/** Fill hard walk windows for the live week when seed used index-based ids. */
function ensureCurrentWeekHardWindows(
  dir: Household[],
  current: Visit[],
  weekNumber: number,
): { visits: Visit[]; added: Visit[] } {
  const added = missingHardWindowSlotVisits(dir, current, weekNumber)
  if (added.length === 0) return { visits: current, added }
  return { visits: [...current, ...added], added }
}

export default function App() {
  const [ready, setReady] = useState(false)
  const [bootError, setBootError] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [directory, setDirectory] = useState<Household[]>([])
  const [visits, setVisits] = useState<Visit[]>([])
  const [incomeHistoryVisits, setIncomeHistoryVisits] = useState<Visit[]>([])
  const [incomeRateCard, setIncomeRateCard] =
    useState<RateCardLookup>(incompleteRateCard)
  const [changeLog, setChangeLog] = useState<ChangeLogEntry[]>([])
  const [unseenIds, setUnseenIds] = useState<Set<string>>(() => new Set())
  const [activeWeek, setActiveWeek] = useState(CURRENT_WEEK)
  const [activeDay, setActiveDay] = useState<DayId>(() => getTodayDay())
  const [todayDay, setTodayDay] = useState<DayId>(() => getTodayDay())
  const todayDateKeyRef = useRef(getEasternDateKey())
  // Restored after staff PIN unlock — App only mounts once the gate opens.
  const [view, setView] = useState<AppView>(() => loadLastDispatchView())
  const [scheduleViewer, setScheduleViewer] = useState<Partner | null>(
    loadViewer,
  )
  const [sheetOpen, setSheetOpen] = useState(false)
  const [proposal, setProposal] = useState<VoiceProposal | null>(null)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [claimBlock, setClaimBlock] = useState<string | null>(null)
  const [routesFlash, setRoutesFlash] = useState<string | null>(null)
  const [routesBusy, setRoutesBusy] = useState(false)
  const [rescheduleFlash, setRescheduleFlash] = useState<string | null>(null)
  const [portalBookings, setPortalBookings] = useState<StaffPortalBooking[]>(
    [],
  )
  const [pendingBusyId, setPendingBusyId] = useState<string | null>(null)
  const [portalDetailItem, setPortalDetailItem] =
    useState<ActionableItem | null>(null)
  const [portalDetail, setPortalDetail] =
    useState<StaffPortalClientDetail | null>(null)
  const [portalDetailLoading, setPortalDetailLoading] = useState(false)
  const [portalDetailError, setPortalDetailError] = useState<string | null>(
    null,
  )
  const [messagesUnread, setMessagesUnread] = useState(0)
  const [messageSeed, setMessageSeed] = useState<{
    clientUserId: string
    bookingId: string | null
    clientName: string | null
  } | null>(null)

  function changeDay(day: DayId) {
    setActiveDay(day)
    setRoutesFlash(null)
    setRescheduleFlash(null)
  }

  function commitManualReschedule(
    result: ManualRescheduleResult,
    board: 'schedule' | 'dispatch',
  ) {
    const patch = new Map(result.updates.map((u) => [u.id, u]))
    setVisits((prev) => prev.map((v) => patch.get(v.id) ?? v))
    for (const u of result.updates) saveVisit(u)

    const moved =
      result.updates.find((u) => u.id === result.movedVisitId) ??
      result.ordered.find((v) => v.id === result.movedVisitId)
    const name = moved
      ? (byId[moved.householdId]?.name ?? moved.householdId)
      : result.movedVisitId
    const warnText =
      result.warnings.length > 0
        ? result.warnings.map((w) => w.message).join(' · ')
        : null
    const base = result.windowChanged
      ? `Moved ${name} (window updated)`
      : `Reordered ${name}`
    setRescheduleFlash(warnText ? `${base}. Warning: ${warnText}` : `${base}.`)
    logChange(
      'manual',
      `${board === 'schedule' ? 'Today' : 'Schedule'} · ${base}${
        warnText ? ` · ${warnText}` : ''
      }`,
      result.movedVisitId,
    )
  }

  /** Remember last K9 dispatch page across close / reopen (after PIN unlock). */
  useEffect(() => {
    saveLastDispatchView(view)
  }, [view])

  /** Keep "Today" and default day in sync with America/New_York calendar date. */
  useEffect(() => {
    let midnightTimer = 0

    const applyEasternToday = () => {
      const key = getEasternDateKey()
      const day = getTodayDay()
      setTodayDay(day)
      if (todayDateKeyRef.current !== key) {
        todayDateKeyRef.current = key
        setActiveDay(day)
        setActiveWeek(CURRENT_WEEK)
        setRoutesFlash(null)
      }
    }

    const scheduleMidnight = () => {
      window.clearTimeout(midnightTimer)
      const wait = msUntilNextEasternMidnight() + 250
      midnightTimer = window.setTimeout(() => {
        applyEasternToday()
        scheduleMidnight()
      }, Math.min(wait, 2_147_483_647))
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') applyEasternToday()
    }

    applyEasternToday()
    scheduleMidnight()
    window.addEventListener('focus', applyEasternToday)
    document.addEventListener('visibilitychange', onVisible)
    const poll = window.setInterval(applyEasternToday, 60_000)

    return () => {
      window.clearTimeout(midnightTimer)
      window.clearInterval(poll)
      window.removeEventListener('focus', applyEasternToday)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    let unsubscribe = () => {}

    ;(async () => {
      try {
        const board = await loadBoard()
        if (cancelled) return
        const patchedDir = mergeSeedWalkWindows(board.directory)
        const income = loadIncomeFoundationOntoDirectory(patchedDir)
        setDirectory(income.directory)
        setIncomeHistoryVisits(income.historyVisits)
        setIncomeRateCard(income.rates)
        for (const h of income.directory) {
          const before = board.directory.find((x) => x.id === h.id)
          if (!before) {
            void upsertHousehold(h).catch(reportSync)
            continue
          }
          const windowsChanged =
            JSON.stringify(before.walkWindows) !==
            JSON.stringify(h.walkWindows)
          const ratesChanged =
            JSON.stringify(before.visitRates ?? null) !==
            JSON.stringify(h.visitRates ?? null)
          const cocoFixed = needsCocoIdentityFix(before)
          if (windowsChanged || ratesChanged || cocoFixed) {
            void upsertHousehold(h).catch(reportSync)
          }
        }
        const withCurrent = ensureCurrentWeekHardWindows(
          income.directory,
          board.visits,
          CURRENT_WEEK,
        )
        const withNext = ensureWeekVisits(
          income.directory,
          withCurrent.visits,
          NEXT_WEEK,
        )
        setVisits(withNext.visits)
        const bootAdded = [...withCurrent.added, ...withNext.added]
        for (const v of bootAdded) {
          void upsertVisit(v).catch(reportSync)
        }
        if (bootAdded.length > 0) {
          const parts: string[] = []
          if (withCurrent.added.length > 0) {
            parts.push(
              `${withCurrent.added.length} hard walk-window visit${withCurrent.added.length === 1 ? '' : 's'} · W${CURRENT_WEEK}`,
            )
          }
          if (withNext.added.length > 0) {
            parts.push(
              `${withNext.added.length} Molly hard walk-window visits · W${NEXT_WEEK}`,
            )
          }
          const entry: ChangeLogEntry = {
            id: createId('log'),
            at: new Date().toISOString(),
            source: 'seed',
            summary: `Populated ${parts.join('; ')}`,
          }
          setChangeLog([...board.changeLog, entry])
          void insertChangeLog(entry).catch(reportSync)
        } else {
          setChangeLog(board.changeLog)
        }
        setReady(true)
        void refreshPortalBookings()
        unsubscribe = subscribeBoard({
          onHousehold: (h) => {
            setDirectory((prev) => {
              const i = prev.findIndex((x) => x.id === h.id)
              if (i === -1) return [...prev, h]
              const next = [...prev]
              next[i] = h
              return next
            })
          },
          onVisit: (v) => {
            setVisits((prev) => {
              const i = prev.findIndex((x) => x.id === v.id)
              if (i === -1) return [...prev, v]
              const next = [...prev]
              next[i] = v
              return next
            })
          },
          onVisitDeleted: (id) => {
            setVisits((prev) => prev.filter((v) => v.id !== id))
            setUnseenIds((prev) => {
              if (!prev.has(id)) return prev
              const next = new Set(prev)
              next.delete(id)
              return next
            })
          },
          onLog: (e) => {
            setChangeLog((prev) =>
              prev.some((x) => x.id === e.id) ? prev : [...prev, e],
            )
          },
        })
      } catch (err) {
        if (cancelled) return
        const message =
          err instanceof Error ? err.message : 'Failed to load shared board'
        setBootError(message)
      }
    })()

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const dayLabel = DAYS.find((d) => d.id === activeDay)?.label ?? activeDay
  const byId = useMemo(
    () => Object.fromEntries(directory.map((h) => [h.id, h])),
    [directory],
  )

  const dayVisits = useMemo(
    () =>
      sortVisits(
        visits.filter(
          (v) => v.weekNumber === activeWeek && v.day === activeDay,
        ),
      ),
    [visits, activeWeek, activeDay],
  )
  const dayCoverage = useMemo(
    () => computeDayCoverage(dayVisits),
    [dayVisits],
  )
  const actionable = useMemo(
    () => resolveActionableList(visits, byId, portalBookings),
    [visits, byId, portalBookings],
  )
  const pendingCount = actionable.pendingCount
  const navUrgency = useMemo(() => {
    if (actionable.items.length === 0) return null
    if (actionable.items.some((i) => i.urgency === 'urgent')) return 'urgent'
    if (actionable.items.some((i) => i.urgency === 'soon')) return 'soon'
    return null
  }, [actionable])

  async function refreshPortalBookings() {
    try {
      await ensureStaffAuthSession()
      const rows = await fetchRequestedPortalBookings()
      setPortalBookings(rows)
    } catch (err) {
      console.warn(
        'portal booking refresh failed:',
        err instanceof Error ? err.message : err,
      )
      setPortalBookings([])
    }
  }

  function setViewer(partner: Partner | null) {
    setScheduleViewer(partner)
    try {
      if (partner) localStorage.setItem(VIEWER_KEY, partner)
      else localStorage.removeItem(VIEWER_KEY)
    } catch {
      /* ignore */
    }
  }

  function saveHandlerUpdate(visitId: string, update: HandlerVisitUpdate) {
    replaceVisit(visitId, (v) => ({ ...v, handlerUpdate: update }))
    const name = byId[visits.find((v) => v.id === visitId)?.householdId ?? '']
      ?.name
    logChange(
      'dispatch',
      `Care update · ${name ?? visitId}${update.photoUrl ? ' + photo' : ''}`,
      visitId,
    )
  }

  function setVisitPrice(visitId: string, price: number) {
    const visit = visits.find((v) => v.id === visitId)
    const name = visit ? byId[visit.householdId]?.name ?? visitId : visitId
    replaceVisit(visitId, (v) => ({
      ...v,
      price,
      priceStatus: 'set',
      serviceId: v.serviceId ?? v.serviceType,
    }))
    logChange(
      'dispatch',
      price === 0
        ? `Booking price · complimentary · ${name}`
        : `Booking price · $${price} · ${name}`,
      visitId,
    )
  }

  function setClientTypicalRate(householdId: string, price: number) {
    const household = byId[householdId]
    if (!household) return
    // Booking “also set as typical” writes the default-service rate-card line.
    const defaultId =
      serviceIdForDispatch(household.defaultService) ?? ('walk' as const)
    setClientRateLine(householdId, defaultId, price)
  }

  function setClientRateLine(
    householdId: string,
    serviceId: PortalServiceId,
    amount: number,
  ) {
    const household = byId[householdId]
    if (!household) return
    const next = withClientServiceRate(household, serviceId, amount)
    setDirectory((prev) =>
      prev.map((h) => (h.id === householdId ? next : h)),
    )
    void upsertHousehold(next).catch(reportSync)
    const label = rateCardLabel(serviceId)
    logChange(
      'dispatch',
      amount === 0
        ? `Client rate · ${label} · complimentary · ${household.name}`
        : `Client rate · ${label} · $${amount} · ${household.name}`,
    )
  }

  function openActionableItem(item: ActionableItem) {
    if (item.kind === 'visit' && item.visitId) {
      setActiveWeek(item.weekNumber)
      setActiveDay(item.day)
      logChange(
        'dispatch',
        `Opened pending visit · ${item.title} · W${item.weekNumber} ${item.day}`,
        item.visitId,
      )
      return
    }
    if (item.kind === 'portal_booking' && item.bookingId) {
      logChange(
        'dispatch',
        `Opened portal booking request · ${item.title}`,
      )
    }
  }

  function clearPortalDetail() {
    setPortalDetailItem(null)
    setPortalDetail(null)
    setPortalDetailError(null)
    setPortalDetailLoading(false)
  }

  async function openPortalDetail(item: ActionableItem) {
    if (item.kind !== 'portal_booking' || !item.clientUserId) {
      setPortalDetailError('Portal client id missing for this request.')
      setPortalDetailItem(item)
      setPortalDetail(null)
      return
    }
    setPortalDetailItem(item)
    setPortalDetail(null)
    setPortalDetailError(null)
    setPortalDetailLoading(true)
    try {
      await ensureStaffAuthSession()
      const detail = await fetchStaffPortalClientDetail(
        item.clientUserId,
        item.bookingId,
      )
      setPortalDetail(detail)
    } catch (err) {
      setPortalDetailError(
        err instanceof Error
          ? err.message
          : 'Could not load portal client detail',
      )
    } finally {
      setPortalDetailLoading(false)
    }
  }

  async function confirmPendingItem(item: ActionableItem) {
    if (item.kind === 'visit' && item.visitId) {
      confirmVisit(item.visitId)
      return
    }
    if (item.kind === 'portal_booking' && item.bookingId) {
      setPendingBusyId(item.id)
      try {
        await setPortalBookingStatus(item.bookingId, 'confirmed')
        setPortalBookings((prev) =>
          prev.filter((b) => b.id !== item.bookingId),
        )
        clearPortalDetail()
        logChange(
          'dispatch',
          `Confirmed portal booking · ${item.title}`,
        )
      } catch (err) {
        reportSync(err)
      } finally {
        setPendingBusyId(null)
      }
    }
  }

  async function rejectPendingItem(item: ActionableItem) {
    if (item.kind === 'visit' && item.visitId) {
      cancelVisit(item.visitId, 'dispatch')
      return
    }
    if (item.kind === 'portal_booking' && item.bookingId) {
      setPendingBusyId(item.id)
      try {
        await setPortalBookingStatus(item.bookingId, 'cancelled')
        setPortalBookings((prev) =>
          prev.filter((b) => b.id !== item.bookingId),
        )
        clearPortalDetail()
        logChange(
          'dispatch',
          `Rejected portal booking · ${item.title}`,
        )
      } catch (err) {
        reportSync(err)
      } finally {
        setPendingBusyId(null)
      }
    }
  }

  const moreActive = MORE_APP_VIEWS.includes(view)

  function goMoreHome() {
    clearPortalDetail()
    setMessageSeed(null)
    setView('more')
  }

  function openMessageClientFromPending() {
    const item = portalDetailItem
    const client = portalDetail?.client
    const clientUserId = item?.clientUserId ?? client?.userId
    if (!clientUserId) {
      setPortalDetailError('Portal client id missing — cannot start a message.')
      return
    }
    setMessageSeed({
      clientUserId,
      bookingId: item?.bookingId ?? portalDetail?.booking?.id ?? null,
      clientName: client?.fullName ?? item?.title ?? null,
    })
    clearPortalDetail()
    setView('portal-messages')
  }

  useEffect(() => {
    if (!ready) return
    if (view === 'actionable' || view === 'more') {
      void refreshPortalBookings()
    }
    if (view === 'more' || view === 'portal-messages') {
      void listStaffPortalConversations()
        .then((rows) =>
          setMessagesUnread(
            rows.reduce((sum, r) => sum + r.unreadFromClient, 0),
          ),
        )
        .catch(() => {
          /* messaging migration may not be applied yet */
        })
    }
    if (view !== 'actionable') {
      clearPortalDetail()
    }
    if (view !== 'portal-messages') {
      setMessageSeed(null)
    }
  }, [ready, view])

  function reportSync(err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Could not sync to Supabase'
    setSyncError(message)
  }

  function saveVisit(visit: Visit) {
    void upsertVisit(visit).catch(reportSync)
  }

  function replaceVisit(id: string, updater: (v: Visit) => Visit) {
    let nextVisit: Visit | null = null
    setVisits((prev) =>
      prev.map((v) => {
        if (v.id !== id) return v
        nextVisit = updater(v)
        return nextVisit
      }),
    )
    if (nextVisit) saveVisit(nextVisit)
  }

  function goLastWeek() {
    const prev = activeWeek - 1
    setActiveWeek(prev)
    logChange('dispatch', `Opened ${weekLabel(prev)}`)
  }

  function goCurrentWeek() {
    setActiveWeek(CURRENT_WEEK)
    if (activeWeek !== CURRENT_WEEK) {
      logChange('dispatch', `Jumped to current ${weekLabel(CURRENT_WEEK)}`)
    }
  }

  function goNextWeek() {
    const next = activeWeek + 1
    setActiveWeek(next)
    const withWeek = ensureWeekVisits(directory, visits, next)
    if (withWeek.added.length > 0) {
      setVisits(withWeek.visits)
      for (const v of withWeek.added) saveVisit(v)
      logChange(
        'seed',
        `Populated ${withWeek.added.length} hard walk-window visits · W${next}`,
      )
    } else {
      logChange('dispatch', `Opened ${weekLabel(next)}`)
    }
  }

  function logChange(
    source: ChangeSource,
    summary: string,
    visitId?: string,
  ) {
    const entry: ChangeLogEntry = {
      id: createId('log'),
      at: new Date().toISOString(),
      source,
      summary,
      visitId,
    }
    setChangeLog((prev) => [...prev, entry])
    void insertChangeLog(entry).catch(reportSync)
  }

  function markSeen(id: string) {
    setUnseenIds((prev) => {
      if (!prev.has(id)) return prev
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }

  function setStatus(id: string, status: Visit['status']) {
    const visit = visits.find((v) => v.id === id)
    const name = visit ? byId[visit.householdId]?.name ?? id : id
    replaceVisit(id, (v) => ({ ...v, status }))
    if (status === 'confirmed' || status === 'completed') markSeen(id)
    logChange('dispatch', `Status → ${status} · ${name}`, id)
  }

  function confirmVisit(id: string) {
    const visit = visits.find((v) => v.id === id)
    const name = visit ? byId[visit.householdId]?.name ?? id : id
    replaceVisit(id, (v) => ({ ...v, status: 'confirmed' }))
    markSeen(id)
    logChange('dispatch', `Verified entry · ${name}`, id)
  }

  function cancelVisit(id: string, source: ChangeSource = 'dispatch') {
    const visit = visits.find((v) => v.id === id)
    const name = visit ? byId[visit.householdId]?.name ?? id : id
    replaceVisit(id, (v) => ({
      ...v,
      status: 'canceled',
      claimedBy: [],
      cancellation: {
        at: new Date().toISOString(),
        reason: 'Canceled from dispatch',
      },
    }))
    markSeen(id)
    logChange(source, `Canceled visit · ${name}`, id)
  }

  function uncancelVisit(id: string) {
    const visit = visits.find((v) => v.id === id)
    if (!visit || visit.status !== 'canceled') return
    const name = byId[visit.householdId]?.name ?? id
    replaceVisit(id, (v) => {
      const { cancellation: _cleared, ...rest } = v
      return { ...rest, status: 'pending' }
    })
    setUnseenIds((prev) => new Set(prev).add(id))
    logChange('dispatch', `Uncanceled visit · ${name}`, id)
  }

  function removeVisit(id: string) {
    const visit = visits.find((v) => v.id === id)
    if (!visit) return
    const name = byId[visit.householdId]?.name ?? id
    setVisits((prev) => prev.filter((v) => v.id !== id))
    markSeen(id)
    void deleteVisitRemote(id).catch(reportSync)
    logChange('dispatch', `Deleted visit · ${name}`, id)
  }

  /** Explicit accept/lock — does not change Grab; reorders claimed stops. */
  async function generateRoutes() {
    if (routesBusy) return
    const daySlice = visits.filter(
      (v) =>
        v.weekNumber === activeWeek &&
        v.day === activeDay &&
        v.status !== 'canceled',
    )
    const partners: Partner[] = ['Chase', 'Christina']
    const byVisitId = new Map<string, Visit>()
    for (const v of daySlice) byVisitId.set(v.id, { ...v })

    setRoutesBusy(true)
    setRoutesFlash('Building routes from road drive times…')

    let touched = 0
    let provider: TravelProvider = 'osrm'
    const allConflicts: RouteConflict[] = []
    const lockedPartners: Partner[] = []
    try {
      for (const partner of partners) {
        const result = await optimizeHandlerRoute(
          daySlice,
          directory,
          partner,
        )
        provider = result.provider
        if (!result.feasible) {
          allConflicts.push(...result.conflicts)
          continue
        }
        if (result.ordered.length === 0) continue
        const stamped = withRouteOrder(result.ordered, partner)
        let driveByVisit = new Map<string, number>()
        try {
          const snap = await buildDriveSnapshot(result.ordered, directory)
          driveByVisit = driveMinutesByVisitId(snap.legs, HOME.id)
        } catch {
          /* drive stamp is best-effort for $/hr */
        }
        for (const next of stamped) {
          const prev = byVisitId.get(next.id) ?? next
          const drive = driveByVisit.get(next.id)
          byVisitId.set(next.id, {
            ...prev,
            routeOrder: { ...prev.routeOrder, ...next.routeOrder },
            driveTimeMin:
              drive != null ? drive : prev.driveTimeMin,
          })
          touched += 1
        }
        lockedPartners.push(partner)
      }
    } catch (err) {
      setRoutesFlash(
        err instanceof Error
          ? `Could not build routes: ${err.message}`
          : 'Could not build routes from maps.',
      )
      setRoutesBusy(false)
      return
    }

    if (allConflicts.length > 0 && touched === 0) {
      setRoutesFlash(formatRouteConflicts(allConflicts))
      logChange(
        'dispatch',
        `Route conflict · ${dayLabel} · ${allConflicts[0]?.detail ?? 'unworkable'}`,
      )
      setRoutesBusy(false)
      return
    }

    if (touched === 0) {
      setRoutesFlash('Nothing claimed yet — grab walks first, then generate.')
      setRoutesBusy(false)
      return
    }

    const updates = [...byVisitId.values()]
    setVisits((prev) =>
      prev.map((v) => {
        const u = byVisitId.get(v.id)
        return u ?? v
      }),
    )
    for (const u of updates) saveVisit(u)
    const source =
      provider === 'osrm' ? 'road network (OSM)' : 'approx roads'
    if (allConflicts.length > 0) {
      setRoutesFlash(
        `Locked for ${lockedPartners.join(' + ')} via ${source}. ${formatRouteConflicts(allConflicts, { partialLock: true })}`,
      )
      logChange(
        'dispatch',
        `Generated routes (partial) · ${dayLabel} · ${source}`,
      )
    } else {
      setRoutesFlash(
        `Routes locked for ${dayLabel}: window-safe stop order from ${source} drive times.`,
      )
      logChange('dispatch', `Generated routes · ${dayLabel} · ${source}`)
    }
    setRoutesBusy(false)
  }

  function claim(id: string, partner: Partner) {
    const visit = visits.find((v) => v.id === id)
    if (!visit) return

    const already = visit.claimedBy.includes(partner)
    if (!already) {
      const household = byId[visit.householdId]
      if (household?.handlerRestrictions.includes(partner)) {
        setClaimBlock(`${partner} is restricted for ${household.name}`)
        return
      }
      const projected = {
        ...visit,
        claimedBy: [...visit.claimedBy, partner],
      }
      const blocks = checkLogistics({
        visits,
        directory,
        candidate: projected,
        assignTo: partner,
      }).filter((f) => f.level === 'block')
      if (blocks.length > 0) {
        setClaimBlock(blocks[0]?.message ?? `${partner} cannot claim this visit`)
        return
      }
    }
    setClaimBlock(null)
    const name = byId[visit.householdId]?.name ?? id
    replaceVisit(id, (v) => {
      const claimedBy = already
        ? v.claimedBy.filter((p) => p !== partner)
        : [...v.claimedBy, partner]
      return { ...v, claimedBy }
    })
    logChange(
      'dispatch',
      already
        ? `Unclaimed by ${partner} · ${name}`
        : `Claimed by ${partner} · ${name}`,
      id,
    )
  }

  function claimBoth(id: string) {
    const visit = visits.find((v) => v.id === id)
    if (!visit) return
    const household = byId[visit.householdId]
    const allowed: Partner[] = (['Chase', 'Christina'] as Partner[]).filter(
      (p) => !household?.handlerRestrictions.includes(p),
    )
    if (allowed.length === 0) {
      setClaimBlock(`No handlers available for ${household?.name ?? 'this visit'}`)
      return
    }
    const bothOn =
      allowed.every((p) => visit.claimedBy.includes(p)) &&
      visit.claimedBy.length === allowed.length
    if (!bothOn) {
      for (const partner of allowed) {
        if (visit.claimedBy.includes(partner)) continue
        const projected = {
          ...visit,
          claimedBy: [...new Set([...visit.claimedBy, ...allowed])],
        }
        const blocks = checkLogistics({
          visits,
          directory,
          candidate: projected,
          assignTo: partner,
        }).filter((f) => f.level === 'block')
        if (blocks.length > 0) {
          setClaimBlock(
            blocks[0]?.message ?? `${partner} cannot claim this visit`,
          )
          return
        }
      }
    }
    setClaimBlock(null)
    replaceVisit(id, (v) => ({
      ...v,
      claimedBy: bothOn ? [] : allowed,
    }))
    logChange(
      'dispatch',
      bothOn
        ? `Cleared dual claim · ${household?.name ?? id}`
        : `Both handlers claimed · ${household?.name ?? id}`,
      id,
    )
  }

  function addVisit(input: NewVisitInput) {
    const household = byId[input.householdId]
    const inherited = household
      ? inheritVisitPrice(household, input.serviceType)
      : { price: input.price, priceStatus: 'tbd' as const, serviceId: input.serviceType }
    const draft: Visit = {
      id: createId('visit'),
      weekNumber: activeWeek,
      day: activeDay,
      claimedBy: [],
      status: 'pending',
      householdId: input.householdId,
      timeWindow: input.timeWindow,
      hardTime: input.hardTime,
      durationMin:
        household?.customDurationMin != null
          ? household.customDurationMin
          : input.durationMin,
      price:
        inherited.priceStatus === 'set' ? inherited.price : input.price,
      priceStatus: inherited.priceStatus,
      serviceId: inherited.serviceId,
      serviceType: input.serviceType,
      notes: input.notes,
      sitCare: input.sitCare,
      seriesId: input.seriesId,
    }

    setVisits((prev) => [...prev, draft])
    saveVisit(draft)
    setUnseenIds((prev) => new Set(prev).add(draft.id))
    logChange(
      'manual',
      `Added (needs confirm) · ${household?.name ?? draft.householdId} · W${activeWeek} ${draft.day} ${draft.timeWindow}`,
      draft.id,
    )
  }

  function onParseVoice(raw: string) {
    const result = parseVoiceCommand(raw, {
      directory,
      visits,
      activeDay,
    })
    if ('error' in result) {
      setProposal(null)
      setVoiceError(result.error)
      return
    }
    setVoiceError(null)
    setProposal(result)
  }

  function applyProposal() {
    if (!proposal) return
    const { action } = proposal

    if (action.kind === 'cancel') {
      cancelVisit(action.visitId, 'voice')
    } else if (action.kind === 'move') {
      const visit = visits.find((v) => v.id === action.visitId)
      const name = visit
        ? byId[visit.householdId]?.name ?? action.visitId
        : action.visitId
      replaceVisit(action.visitId, (v) => ({
        ...v,
        day: action.toDay,
        timeWindow: action.toWindow,
        status: v.status === 'completed' ? v.status : 'pending',
      }))
      setUnseenIds((prev) => new Set(prev).add(action.visitId))
      logChange(
        'voice',
        `Moved ${name} → ${action.toDay} ${action.toWindow}`,
        action.visitId,
      )
      setActiveDay(action.toDay)
    } else if (action.kind === 'add' || action.kind === 'meet') {
      const household = byId[action.householdId]
      if (!household) return
      const serviceType =
        action.kind === 'meet' ? 'meet_and_greet' : action.serviceType
      const timeWindow =
        action.kind === 'add' ? action.timeWindow : 'afternoon'
      const day = action.day
      const inherited = inheritVisitPrice(household, serviceType)
      const draft: Visit = {
        id: createId('visit'),
        weekNumber: activeWeek,
        householdId: action.householdId,
        day,
        timeWindow,
        hardTime: action.hardTime,
        durationMin: resolveDuration(household, serviceType),
        price: inherited.price,
        priceStatus: inherited.priceStatus,
        serviceId: inherited.serviceId,
        serviceType,
        status: 'pending',
        claimedBy: [],
      }
      setVisits((prev) => [...prev, draft])
      saveVisit(draft)
      setUnseenIds((prev) => new Set(prev).add(draft.id))
      logChange(
        'voice',
        `Voice added (needs confirm) · ${household.name} · W${activeWeek} ${day}${action.hardTime ? ` at ${action.hardTime}` : ` ${timeWindow}`}`,
        draft.id,
      )
      setActiveDay(day)
    }

    setProposal(null)
    setVoiceError(null)
  }

  if (bootError) {
    return (
      <div className="app">
        <p className="banner-block" role="alert">
          Shared board failed to load: {bootError}
        </p>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="app">
        <p className="empty">Loading shared board…</p>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">Shared K9 dispatch</p>
          <h1>Legacy K9 Handling Dispatch</h1>
        </div>
        <div className="week-badge" aria-label={weekLabel(activeWeek)}>
          <span>Week</span>
          <strong>{activeWeek}</strong>
        </div>
      </header>

      {syncError ? (
        <p className="banner-block" role="alert">
          Sync issue: {syncError}
          <button type="button" onClick={() => setSyncError(null)}>
            Dismiss
          </button>
        </p>
      ) : null}

      <nav className="view-tabs view-tabs-primary" aria-label="Views">
        <button
          type="button"
          className={`day-tab${view === 'today' ? ' active' : ''}`}
          aria-pressed={view === 'today'}
          onClick={() => setView('today')}
        >
          Today
        </button>
        <button
          type="button"
          className={`day-tab${view === 'schedule' ? ' active' : ''}`}
          aria-pressed={view === 'schedule'}
          aria-label={
            pendingCount > 0
              ? `Schedule, ${pendingCount} pending`
              : 'Schedule'
          }
          onClick={() => setView('schedule')}
        >
          Schedule
          {pendingCount > 0 ? (
            <span className="actionable-count-badge has-items is-glowing nav-inline-badge">
              {pendingCount}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className={`day-tab${moreActive ? ' active' : ''}${pendingCount > 0 ? ' has-pending' : ''}`}
          aria-pressed={moreActive}
          aria-label={
            pendingCount > 0 ? `More, ${pendingCount} pending` : 'More'
          }
          onClick={() => setView('more')}
        >
          More
          {pendingCount > 0 ? (
            <span className="actionable-count-badge has-items is-glowing nav-inline-badge">
              {pendingCount}
            </span>
          ) : null}
        </button>
      </nav>

      {view === 'today' ? (
        <>
          <WeekNav
            activeWeek={activeWeek}
            onLastWeek={goLastWeek}
            onCurrentWeek={goCurrentWeek}
            onNextWeek={goNextWeek}
          />
          <MySchedulePanel
            activeWeek={activeWeek}
            activeDay={activeDay}
            todayDay={todayDay}
            directory={directory}
            visits={visits}
            viewer={scheduleViewer}
            onViewerChange={setViewer}
            onDayChange={changeDay}
            onSaveUpdate={saveHandlerUpdate}
            onMarkComplete={(id) => setStatus(id, 'completed')}
            onPriceChange={setVisitPrice}
            onClientRateChange={setClientTypicalRate}
            onManualReschedule={(result) =>
              commitManualReschedule(result, 'schedule')
            }
            rescheduleFlash={rescheduleFlash}
          />
        </>
      ) : view === 'schedule' ? (
        <>
          <WeekNav
            activeWeek={activeWeek}
            onLastWeek={goLastWeek}
            onCurrentWeek={goCurrentWeek}
            onNextWeek={goNextWeek}
          />

          <SchedulePendingStrip
            pendingCount={pendingCount}
            urgency={navUrgency}
            onOpenPending={() => setView('actionable')}
          />

          <nav className="day-tabs" aria-label="Days">
            {DAYS.map((day) => {
              const isToday = isTodayInWeek(activeWeek, day.id, todayDay)
              return (
                <button
                  key={day.id}
                  type="button"
                  className={`day-tab${activeDay === day.id ? ' active' : ''}${isToday ? ' is-today' : ''}`}
                  aria-pressed={activeDay === day.id}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => changeDay(day.id)}
                >
                  {day.label}
                  {isToday ? <span className="today-dot">Today</span> : null}
                </button>
              )
            })}
          </nav>

          <DayCoverageBar dayLabel={dayLabel} coverage={dayCoverage} />

          <DispatchSearch
            directory={directory}
            dayVisits={dayVisits}
            dayLabel={dayLabel}
          />

          <GenerateRoutesBar
            dayLabel={dayLabel}
            coverage={dayCoverage}
            claimedStops={
              dayVisits.filter(
                (v) => v.status !== 'canceled' && v.claimedBy.length > 0,
              ).length
            }
            busy={routesBusy}
            onGenerate={() => void generateRoutes()}
            lastMessage={routesFlash}
          />

          {claimBlock ? (
            <p className="banner-block" role="alert">
              {claimBlock}
              <button type="button" onClick={() => setClaimBlock(null)}>
                Dismiss
              </button>
            </p>
          ) : null}

          <DispatchDayList
            dayLabel={dayLabel}
            dayVisits={dayVisits}
            directory={directory}
            unseenIds={unseenIds}
            onStatus={setStatus}
            onConfirmVisit={confirmVisit}
            onClaim={claim}
            onClaimBoth={claimBoth}
            onCancel={(id) => cancelVisit(id, 'dispatch')}
            onUncancel={uncancelVisit}
            onDelete={removeVisit}
            onPriceChange={setVisitPrice}
            onClientRateChange={setClientTypicalRate}
            onManualReschedule={(result) =>
              commitManualReschedule(result, 'dispatch')
            }
            checkFlags={(visit) =>
              checkLogistics({
                visits,
                directory,
                candidate: visit,
                assignTo: visit.claimedBy[0] ?? null,
              })
            }
            rescheduleFlash={rescheduleFlash}
          />

          <button
            type="button"
            className="fab"
            aria-label="Add booking"
            onClick={() => setSheetOpen(true)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 5v14M5 12h14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <AddVisitSheet
            open={sheetOpen}
            day={activeDay}
            dayLabel={dayLabel}
            directory={directory}
            onClose={() => setSheetOpen(false)}
            onSave={addVisit}
          />
        </>
      ) : view === 'more' ? (
        <MorePanel
          pendingCount={pendingCount}
          navUrgency={navUrgency}
          messagesUnread={messagesUnread}
          onOpen={setView}
        />
      ) : view === 'directory' ? (
        <section className="more-destination">
          <MoreSubHead title="Directory" onBack={goMoreHome} />
          <DirectoryPanel
            households={directory}
            onClientRateLineChange={setClientRateLine}
          />
        </section>
      ) : view === 'earnings' ? (
        <section className="more-destination">
          <MoreSubHead title="Earnings" onBack={goMoreHome} />
          <EarningsWorkspace
            visits={visits}
            incomeHistoryVisits={incomeHistoryVisits}
            rateCard={incomeRateCard}
            directory={directory}
            weekNumber={activeWeek}
          />
        </section>
      ) : view === 'history' ? (
        <section className="more-destination">
          <MoreSubHead title="Activity" onBack={goMoreHome} />
          <HistoryPanel entries={changeLog} />
        </section>
      ) : view === 'actionable' ? (
        <section className="more-destination">
          {portalDetailItem ? (
            <PendingPortalDetailPanel
              item={portalDetailItem}
              detail={portalDetail}
              loading={portalDetailLoading}
              error={portalDetailError}
              busy={pendingBusyId === portalDetailItem.id}
              onBack={clearPortalDetail}
              onConfirm={() => void confirmPendingItem(portalDetailItem)}
              onReject={() => void rejectPendingItem(portalDetailItem)}
              onMessageClient={openMessageClientFromPending}
            />
          ) : (
            <>
              <MoreSubHead title="Pending" onBack={goMoreHome} />
              <ActionableItemsPanel
                items={actionable.items}
                pendingCount={pendingCount}
                onOpenItem={openActionableItem}
                onOpenPortalDetail={(item) => void openPortalDetail(item)}
                onConfirm={(item) => void confirmPendingItem(item)}
                onReject={(item) => void rejectPendingItem(item)}
                busyId={pendingBusyId}
              />
            </>
          )}
        </section>
      ) : view === 'library' ? (
        <section className="more-destination">
          <MoreSubHead title="Library" onBack={goMoreHome} />
          <LibraryPanel />
        </section>
      ) : view === 'voice' ? (
        <section className="more-destination" aria-label="Voice commands">
          <MoreSubHead title="Voice commands" onBack={goMoreHome}>
            <p>Hold-to-talk or type — propose add / move / cancel, then confirm.</p>
          </MoreSubHead>
          <VoiceBar
            proposal={proposal}
            error={voiceError}
            onParse={onParseVoice}
            onConfirm={applyProposal}
            onDismiss={() => {
              setProposal(null)
              setVoiceError(null)
            }}
          />
        </section>
      ) : view === 'free-time' ? (
        <FreeTimePanel
          activeWeek={activeWeek}
          activeDay={activeDay}
          visits={visits}
          viewer={scheduleViewer}
          onBack={goMoreHome}
        />
      ) : view === 'photo-backup' ? (
        <PhotoBackupPanel onBack={goMoreHome} />
      ) : view === 'portal-invites' ? (
        <PortalInvitesPanel onBack={goMoreHome} />
      ) : view === 'portal-messages' ? (
        <PortalMessagingPanel
          onBack={goMoreHome}
          seedClientUserId={messageSeed?.clientUserId ?? null}
          seedBookingId={messageSeed?.bookingId ?? null}
          seedClientName={messageSeed?.clientName ?? null}
        />
      ) : null}
    </div>
  )
}
