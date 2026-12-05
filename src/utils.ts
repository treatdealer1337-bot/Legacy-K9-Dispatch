import type {
  DayId,
  Household,
  LogisticsFlag,
  Partner,
  ServiceType,
  TimeWindow,
  Visit,
  VisitStatus,
  VoiceAction,
  VoiceProposal,
} from './types'

export const DAYS: { id: DayId; label: string }[] = [
  { id: 'mon', label: 'Mon' },
  { id: 'tue', label: 'Tue' },
  { id: 'wed', label: 'Wed' },
  { id: 'thu', label: 'Thu' },
  { id: 'fri', label: 'Fri' },
  { id: 'sat', label: 'Sat' },
  { id: 'sun', label: 'Sun' },
]

export const TIME_WINDOWS: { id: TimeWindow; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'late', label: 'Late night' },
]

/** Labels aligned with portal catalog IDs (LH-32 / pricing-earnings-service-ids). */
export const SERVICE_TYPES: { id: ServiceType; label: string }[] = [
  { id: 'short_visit', label: 'Drop-in visit (30)' },
  { id: 'walk', label: 'Scheduled walk (30)' },
  { id: 'extended', label: 'Extended walk (60)' },
  { id: 'pet_sit', label: 'Pet sitting' },
  { id: 'house_sit', label: 'Overnight house sitting' },
  { id: 'meet_and_greet', label: 'Meet & greet' },
  { id: 'crew', label: 'Crew / multi-dog' },
]

/** Feeding / sit-care fields only for pet sit and overnight house sit. */
export function serviceIncludesFeeding(type: ServiceType): boolean {
  return type === 'pet_sit' || type === 'house_sit'
}

/** Itemized sit slots for the stretch schedule (2–4 visits/day). */
export function sitSlotsForVisitCount(count: number): TimeWindow[] {
  if (count >= 4) return ['morning', 'afternoon', 'evening', 'late']
  if (count >= 3) return ['morning', 'afternoon', 'evening']
  return ['morning', 'evening']
}

/** Long on-site stay (Amy-style day sit or overnight house sit). */
export function isDayStay(visit: Pick<Visit, 'serviceType' | 'durationMin'>): boolean {
  return (
    visit.serviceType === 'house_sit' ||
    (visit.serviceType === 'pet_sit' && visit.durationMin >= 240)
  )
}

export const STATUS_LABELS: Record<VisitStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  completed: 'Completed',
  canceled: 'Canceled',
  pending: 'Pending',
}

export const CLASS_LABELS = {
  core: 'Core recurring',
  flexible: 'Flexible',
  occasional: 'Occasional',
} as const

const WINDOW_ORDER: Record<TimeWindow, number> = {
  morning: 0,
  afternoon: 1,
  evening: 2,
  late: 3,
}

/** Everything is 30 min unless a client has an established custom duration (e.g. Molly = 20) */
export const DEFAULT_DURATIONS: Record<ServiceType, number> = {
  walk: 30,
  short_visit: 30,
  extended: 30,
  pet_sit: 30,
  house_sit: 480,
  meet_and_greet: 30,
  crew: 30,
}

export function resolveDuration(
  household: Household | undefined,
  serviceType: ServiceType,
): number {
  if (household?.customDurationMin != null) return household.customDurationMin
  return DEFAULT_DURATIONS[serviceType]
}

export function getIsoWeek(date = new Date()): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export function borderClass(visit: Visit): string {
  if (visit.serviceType === 'pet_sit' || visit.serviceType === 'house_sit') {
    return 'border-sit'
  }
  if (visit.serviceType === 'meet_and_greet') return 'border-meet'
  if (visit.timeWindow === 'late') return 'border-evening'
  return `border-${visit.timeWindow}`
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h}h ${m}m` : `${h}h`
}

/**
 * Legacy helper — prefer `formatBookingPrice` / `RATE_PLACEHOLDER`.
 * Unset / non-finite → Custom · TBD.
 */
export function formatPrice(price: number): string {
  if (!Number.isFinite(price)) return 'Custom · TBD'
  if (price === 0) return '$0 · complimentary'
  return `$${price}`
}

export function formatHours(totalMin: number): string {
  const hours = totalMin / 60
  if (hours === 0) return '0h'
  if (Number.isInteger(hours)) return `${hours}h`
  return `${hours.toFixed(1)}h`
}

export function petNames(household: Household): string {
  return household.pets
    .map((p) => (p.nickname ? `${p.name} (${p.nickname})` : p.name))
    .join(' · ')
}

export function isAddressLocked(household: Household): boolean {
  return Boolean(household.address.verifiedBy)
}

/** Partner-verified addresses cannot be overwritten by unconfirmed input */
export function tryUpdateAddress(
  household: Household,
  next: Household['address'],
): { ok: true; household: Household } | { ok: false; reason: string } {
  if (isAddressLocked(household)) {
    return {
      ok: false,
      reason: `Address for ${household.name} is locked (verified by ${household.address.verifiedBy})`,
    }
  }
  return { ok: true, household: { ...household, address: next } }
}

export function sortVisits(visits: Visit[]): Visit[] {
  return [...visits].sort((a, b) => {
    const aDone = a.status === 'completed' || a.status === 'canceled'
    const bDone = b.status === 'completed' || b.status === 'canceled'
    if (aDone !== bDone) return aDone ? 1 : -1
    const w = WINDOW_ORDER[a.timeWindow] - WINDOW_ORDER[b.timeWindow]
    if (w !== 0) return w
    return a.id.localeCompare(b.id)
  })
}

export function dayStats(visits: Visit[]) {
  const active = visits.filter((v) => v.status !== 'canceled')
  const open = active.filter(
    (v) =>
      v.claimedBy.length === 0 &&
      (v.status === 'requested' ||
        v.status === 'confirmed' ||
        v.status === 'pending'),
  ).length
  const claimed = active.filter(
    (v) => v.claimedBy.length > 0 && v.status !== 'completed',
  ).length
  const remainingMin = active
    .filter((v) => v.status !== 'completed')
    .reduce((sum, v) => sum + v.durationMin, 0)
  return { open, claimed, remainingMin }
}

export function createId(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

/**
 * Logistics hints for handlers in the field.
 * Same-window stacking is allowed — never blocked.
 * Only hard block: explicit handler restrictions on file.
 */
export function checkLogistics(opts: {
  visits: Visit[]
  directory: Household[]
  candidate: {
    id: string
    day: DayId
    timeWindow: TimeWindow
    claimedBy: Partner[]
    householdId: string
    status: Visit['status']
    durationMin?: number
  }
  assignTo?: Partner | null
}): LogisticsFlag[] {
  const flags: LogisticsFlag[] = []
  const household = opts.directory.find((h) => h.id === opts.candidate.householdId)
  const handler =
    opts.assignTo ?? opts.candidate.claimedBy[0] ?? null

  if (handler && household?.handlerRestrictions.includes(handler)) {
    flags.push({
      level: 'block',
      message: `${handler} is restricted for ${household.name}`,
    })
  }

  if (!handler || opts.candidate.status === 'canceled') return flags

  const sameHandler = opts.visits.filter(
    (v) =>
      v.id !== opts.candidate.id &&
      v.day === opts.candidate.day &&
      v.claimedBy.includes(handler) &&
      v.status !== 'canceled' &&
      v.status !== 'completed',
  )

  const stacked = sameHandler.filter(
    (v) => v.timeWindow === opts.candidate.timeWindow,
  )
  if (stacked.length > 0) {
    const names = stacked
      .map((v) => opts.directory.find((h) => h.id === v.householdId)?.name ?? 'visit')
      .join(', ')
    flags.push({
      level: 'warn',
      message: `Stacked in ${opts.candidate.timeWindow} with ${names}`,
    })
  }

  const liveCandidate = opts.visits.find((v) => v.id === opts.candidate.id)
  const candidateDuration =
    opts.candidate.durationMin ?? liveCandidate?.durationMin ?? 0
  const stayCandidate =
    liveCandidate != null
      ? isDayStay(liveCandidate)
      : candidateDuration >= 240

  // Amy / long-stay overlap: warn only — never hard-block a grab
  const otherStay = sameHandler.find((v) => isDayStay(v))
  if (otherStay) {
    const stayName =
      opts.directory.find((h) => h.id === otherStay.householdId)?.name ??
      'day stay'
    flags.push({
      level: 'warn',
      message: `${handler} is also on all-day sit at ${stayName} — check you are not double-booked`,
    })
  } else if (stayCandidate && sameHandler.length > 0) {
    const names = sameHandler
      .map(
        (v) =>
          opts.directory.find((h) => h.id === v.householdId)?.name ?? 'visit',
      )
      .join(', ')
    flags.push({
      level: 'warn',
      message: `All-day sit overlaps ${names} — confirm before you go`,
    })
  }

  const loadMin =
    sameHandler.reduce((sum, v) => sum + v.durationMin, 0) + candidateDuration
  // Soft cue only — 3-hour care windows mean stacking is normal
  if (loadMin > 180 && !stayCandidate && !otherStay) {
    flags.push({
      level: 'warn',
      message: `${handler} day load ~${formatHours(loadMin)} if this grab sticks`,
    })
  }

  return flags
}

function findHousehold(
  directory: Household[],
  phrase: string,
): Household | undefined {
  const q = phrase.toLowerCase()
  const scored = directory
    .map((h) => {
      const names = [h.name, ...h.pets.map((p) => p.name), h.contactName]
      const hit = names.some((n) => q.includes(n.toLowerCase()))
      return hit ? h : null
    })
    .filter(Boolean) as Household[]
  return scored[0]
}

const DAY_SPEECH: Record<DayId, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

function findDay(text: string, fallback: DayId): DayId {
  if (/\bmon(day)?\b/.test(text)) return 'mon'
  if (/\btue(sday)?\b/.test(text)) return 'tue'
  if (/\bwed(nesday)?\b/.test(text)) return 'wed'
  if (/\bthu(rsday)?\b/.test(text)) return 'thu'
  if (/\bfri(day)?\b/.test(text)) return 'fri'
  if (/\bsat(urday)?\b/.test(text)) return 'sat'
  if (/\bsun(day)?\b/.test(text)) return 'sun'
  return fallback
}

function hardTimeFrom(text: string): string | undefined {
  const m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i)
  if (!m) return undefined
  const hour = Number(m[1])
  const mins = m[2] ?? '00'
  const ap = m[3].toUpperCase()
  return `${hour}:${mins} ${ap}`
}

function windowFromHardTime(hardTime: string | undefined): TimeWindow | null {
  if (!hardTime) return null
  const m = hardTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!m) return null
  let hour = Number(m[1]) % 12
  if (/pm/i.test(m[3])) hour += 12
  if (hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  if (hour < 21) return 'evening'
  return 'late'
}

function findWindow(text: string, hardTime?: string): TimeWindow {
  const fromHard = windowFromHardTime(hardTime)
  if (fromHard) return fromHard
  if (/\blate\b|\bnight\b/.test(text)) return 'late'
  if (/\bevening\b|\btonight\b/.test(text)) return 'evening'
  if (/\bafternoon\b/.test(text)) return 'afternoon'
  if (/\bmorning\b/.test(text)) return 'morning'
  return 'morning'
}

function isAddIntent(text: string): boolean {
  return (
    /\badd\b/.test(text) ||
    /\bschedule\b/.test(text) ||
    /\bbook\b/.test(text) ||
    /\bwalk\b/.test(text) ||
    /\bextra\b/.test(text) ||
    /\bhave time\b/.test(text) ||
    /\bcan you\b/.test(text) ||
    /\bcould you\b/.test(text) ||
    /\bdo you (guys )?have\b/.test(text)
  )
}

function confirmSummary(parts: string): string {
  return `${parts} — confirm?`
}

/** Parse natural phrases; caller must confirm before writing */
export function parseVoiceCommand(
  raw: string,
  opts: {
    directory: Household[]
    visits: Visit[]
    activeDay: DayId
  },
): VoiceProposal | { error: string } {
  const text = raw.trim().toLowerCase()
  if (!text) {
    return {
      error: 'Hold the mic and say something like “walk Winnie and Willow Wednesday at 11 AM”.',
    }
  }

  const household = findHousehold(opts.directory, text)
  const day = findDay(text, opts.activeDay)
  const hardTime = hardTimeFrom(raw)
  const window = findWindow(text, hardTime)
  const dayName = DAY_SPEECH[day]

  if (/\bcancel\b|\bcancelled\b|\bcanceled\b/.test(text)) {
    if (!household) {
      return { error: "Which dogs? I didn't match a household to cancel." }
    }
    const match =
      opts.visits.find(
        (v) =>
          v.householdId === household.id &&
          v.day === day &&
          v.timeWindow === window &&
          v.status !== 'canceled',
      ) ??
      opts.visits.find(
        (v) =>
          v.householdId === household.id &&
          v.day === day &&
          v.status !== 'canceled',
      )
    if (!match) {
      return {
        error: `No active visit found for ${household.name} on ${dayName}.`,
      }
    }
    const action: VoiceAction = {
      kind: 'cancel',
      visitId: match.id,
      householdId: household.id,
      day: match.day,
    }
    return {
      id: createId('voice'),
      raw,
      summary: confirmSummary(
        `Cancel ${household.name} on ${DAY_SPEECH[match.day]} ${match.timeWindow} only`,
      ),
      action,
      warnings: checkLogistics({
        visits: opts.visits,
        directory: opts.directory,
        candidate: match,
      }).map((f) => f.message),
    }
  }

  if (/\bmove\b|\breschedule\b/.test(text)) {
    if (!household) {
      return { error: "Which dogs? I didn't match a household to move." }
    }
    const match = opts.visits.find(
      (v) =>
        v.householdId === household.id &&
        v.status !== 'canceled' &&
        v.status !== 'completed',
    )
    if (!match) return { error: `No open visit for ${household.name}.` }
    const action: VoiceAction = {
      kind: 'move',
      visitId: match.id,
      householdId: household.id,
      fromDay: match.day,
      toDay: day,
      toWindow: window,
    }
    const draft = { ...match, day, timeWindow: window }
    return {
      id: createId('voice'),
      raw,
      summary: confirmSummary(
        `Move ${household.name} from ${DAY_SPEECH[match.day]} ${match.timeWindow} to ${dayName}${hardTime ? ` at ${hardTime}` : ` ${window}`}`,
      ),
      action,
      warnings: checkLogistics({
        visits: opts.visits,
        directory: opts.directory,
        candidate: draft,
        assignTo: match.claimedBy[0] ?? null,
      }).map((f) => f.message),
    }
  }

  if (/\bmeet(\s|-)?and(\s|-)?greet\b|\bmeet\b/.test(text)) {
    if (!household) {
      return { error: "Which dogs? I didn't match a household for the meet-and-greet." }
    }
    const action: VoiceAction = {
      kind: 'meet',
      householdId: household.id,
      day,
      hardTime,
    }
    return {
      id: createId('voice'),
      raw,
      summary: confirmSummary(
        `Schedule meet-and-greet for ${household.name} on ${dayName}${hardTime ? ` at ${hardTime}` : ''}`,
      ),
      action,
      warnings: [],
    }
  }

  if (isAddIntent(text)) {
    if (!household) {
      return { error: "Which dogs? I didn't match a household." }
    }
    const serviceType = household.defaultService
    const action: VoiceAction = {
      kind: 'add',
      householdId: household.id,
      day,
      timeWindow: window,
      serviceType,
      hardTime,
    }
    return {
      id: createId('voice'),
      raw,
      summary: confirmSummary(
        `Adding ${household.name}, ${dayName}${hardTime ? ` at ${hardTime}` : ` ${window}`}`,
      ),
      action,
      warnings: checkLogistics({
        visits: opts.visits,
        directory: opts.directory,
        candidate: {
          id: 'new',
          day,
          timeWindow: window,
          claimedBy: [],
          householdId: household.id,
          status: 'requested',
        },
      }).map((f) => f.message),
    }
  }

  return {
    error:
      'Try: walk / add / move / cancel / meet-and-greet — include household and day.',
  }
}
