export type DayId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export type TimeWindow = 'morning' | 'afternoon' | 'evening' | 'late'

export type ServiceType =
  | 'walk'
  | 'short_visit'
  | 'extended'
  | 'pet_sit'
  | 'house_sit'
  | 'meet_and_greet'
  | 'crew'

export type ClientClass = 'core' | 'flexible' | 'occasional'

export type VisitStatus =
  | 'requested'
  | 'confirmed'
  | 'completed'
  | 'canceled'
  | 'pending'

export type Partner = 'Chase' | 'Christina'

/** Primary handler chrome: Today · Schedule · More */
export type AppView =
  | 'today'
  | 'schedule'
  | 'more'
  /** Secondary surfaces opened from More (or deep links) */
  | 'directory'
  | 'history'
  | 'actionable'
  | 'library'
  | 'earnings'
  | 'voice'
  | 'free-time'
  | 'photo-backup'
  | 'portal-invites'
  | 'portal-messages'

/** Views that live under the More tab highlight. */
export const MORE_APP_VIEWS: readonly AppView[] = [
  'more',
  'directory',
  'history',
  'actionable',
  'library',
  'earnings',
  'voice',
  'free-time',
  'photo-backup',
  'portal-invites',
  'portal-messages',
] as const

/* @future Training sessions / reminders / progress models live under `src/future/`.
 * Unused on purpose — do not mount gamified training UX yet. */

/** Who / what produced a calendar change */
export type ChangeSource =
  | 'seed'
  | 'voice'
  | 'manual'
  | 'dispatch'

export interface ChangeLogEntry {
  id: string
  at: string
  source: ChangeSource
  summary: string
  visitId?: string
}

export interface Pet {
  id: string
  name: string
  /** Short name used by handlers (e.g. Coconut → Coco) */
  nickname?: string
}

export interface Address {
  line1: string
  line2?: string
  city: string
  state?: string
  postalCode?: string
  /** For future directions / maps */
  lat?: number
  lng?: number
  /** Partner who verified — when set, address is locked */
  verifiedBy?: Partner
}

/** Clock care window for a recurring slot — hard windows pin route order. */
export interface WalkWindow {
  /** Display start, e.g. "8:00 AM" */
  start: string
  /** Display end, e.g. "9:00 AM" */
  end: string
  /**
   * When true, visits in this slot are hard constraints for route building
   * (pinned; free stops must fit around the window).
   */
  hard: boolean
}

export interface Household {
  id: string
  /** Display label, e.g. "Molly" or "Drogo & Mia" */
  name: string
  pets: Pet[]
  /** Owner / primary contact */
  ownerName: string
  contactName: string
  phone?: string
  address: Address
  /** Freeform directory notes / comments */
  notes?: string
  careInstructions?: string
  classification: ClientClass
  /** Established custom duration in minutes — never replaced by a default */
  customDurationMin?: number
  /**
   * Custom per-client rate (handler-entered). UI shows `Custom · TBD` until
   * `typicalPriceStatus === 'set'`. Weekly tax export (LH-13) waits on Chase.
   * Prefer modular `visitRates` (LH-14); this remains a legacy / default-service
   * mirror so older overrides still resolve.
   */
  typicalPrice?: number
  /** `tbd` (default) until a handler saves an override. */
  typicalPriceStatus?: 'tbd' | 'set'
  /**
   * LH-14 modular rate card — per portal service id. Empty / TBD until Chase
   * provides the monetary spreadsheet. Never invent standard public rates.
   */
  visitRates?: Partial<
    Record<
      string,
      {
        serviceId: string
        amount?: number | null
        status: 'tbd' | 'set'
      }
    >
  >
  defaultService: ServiceType
  /** Partners who must NOT be assigned */
  handlerRestrictions: Partner[]
  /** Core recurring pattern: separate calendar entries per slot */
  recurringSlots?: TimeWindow[]
  /**
   * Per-slot clock windows. Hard windows become `Visit.hardTime` ranges
   * and are treated as hard constraints when generating routes.
   */
  walkWindows?: Partial<Record<TimeWindow, WalkWindow>>
  /**
   * When set, route generation prefers keeping this household adjacent to
   * the paired household inside the same time band (e.g. Coco ↔ Molly).
   */
  routePairWithHouseholdId?: string
  /**
   * How pet sits land on the stretch schedule.
   * `visits` (default) = itemized morning/afternoon/evening entries.
   * `day_stay` = one long on-site block (e.g. Amy 12–8).
   */
  sitStyle?: 'visits' | 'day_stay'
}

export interface SitCare {
  feeding?: string
  medication?: string
  letOut?: string
}

export interface CancellationLog {
  at: string
  reason?: string
}

/** Care update from personal schedule / exported day (not the planning board). */
export interface HandlerVisitUpdate {
  comment?: string
  /** Latest / primary care photo URL (remote or data URL) */
  photoUrl?: string
  photoIds?: string[]
  /** Gallery of displayable URLs (remote preferred; may include data URLs) */
  photoUrls?: string[]
  at: string
  by: Partner
}

export interface Visit {
  id: string
  /** Business week number (e.g. 47) — calendar shows one week at a time */
  weekNumber: number
  householdId: string
  day: DayId
  timeWindow: TimeWindow
  hardTime?: string
  /** Estimated time on site (minutes) — separate from price */
  durationMin: number
  /**
   * Inbound drive minutes when tracked (e.g. after Generate routes).
   * Included in earnings $/hr when present.
   */
  driveTimeMin?: number
  /**
   * Handler-entered charge for this booking. Meaningful when
   * `priceStatus === 'set'` (0 = complimentary). UI shows `Custom · TBD`
   * until set. Only set amounts drive earnings totals.
   */
  price: number
  /** `tbd` (default) until a handler saves a booking override. */
  priceStatus?: 'tbd' | 'set'
  /**
   * Catalog / booking service id — same strings as portal pricing
   * (`short_visit`, `walk`, `pet_sit`, …). Usually matches `serviceType`.
   */
  serviceId?: string
  serviceType: ServiceType
  status: VisitStatus
  /** Empty = open; one or both partners can claim the same visit (meet-and-greets, multi-dog crews) */
  claimedBy: Partner[]
  notes?: string
  sitCare?: SitCare
  cancellation?: CancellationLog
  /** Links individual sit visits across a multi-day / multi-visit job */
  seriesId?: string
  /** Personal-schedule photo + comment — never edited on the grab board */
  handlerUpdate?: HandlerVisitUpdate
  /**
   * Per-handler stop order after “Generate routes” (accept/lock).
   * Independent for Chase vs Christina on dual-claim visits.
   */
  routeOrder?: Partial<Record<Partner, number>>
}

export interface NewVisitInput {
  householdId: string
  timeWindow: TimeWindow
  hardTime?: string
  durationMin: number
  price: number
  serviceType: ServiceType
  notes?: string
  sitCare?: SitCare
  status?: VisitStatus
  seriesId?: string
}

export type VoiceAction =
  | {
      kind: 'add'
      householdId: string
      day: DayId
      timeWindow: TimeWindow
      serviceType: ServiceType
      hardTime?: string
    }
  | {
      kind: 'cancel'
      visitId: string
      householdId: string
      day: DayId
    }
  | {
      kind: 'move'
      visitId: string
      householdId: string
      fromDay: DayId
      toDay: DayId
      toWindow: TimeWindow
    }
  | {
      kind: 'meet'
      householdId: string
      day: DayId
      hardTime?: string
    }

export interface VoiceProposal {
  id: string
  raw: string
  summary: string
  action: VoiceAction
  warnings: string[]
}

export interface LogisticsFlag {
  level: 'warn' | 'block'
  message: string
}
