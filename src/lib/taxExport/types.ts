/**
 * Weekly tax export shapes (LH-13).
 *
 * Amounts and rate math stay out of this file until Chase’s spreadsheet
 * lands. Do not invent tax percentages or pricing here.
 */

import type { DayId, ServiceType, Visit } from '../../types'

/** Stable column contract for future CSV — no dollar logic yet. */
export const WEEKLY_TAX_CSV_HEADERS = [
  'week_number',
  'week_start',
  'week_end',
  'household_id',
  'household_name',
  'service_id',
  'service_label',
  'visit_count',
  'gross',
  'notes',
] as const

export type WeeklyTaxCsvHeader = (typeof WEEKLY_TAX_CSV_HEADERS)[number]

/**
 * One rolled-up line for a household × service within a week.
 * `gross` stays null while the rate card is incomplete.
 */
export interface WeeklyTaxLine {
  weekNumber: number
  weekStart: string
  weekEnd: string
  householdId: string
  householdName: string
  serviceId: string
  serviceLabel: string
  visitCount: number
  /** Null until rates are wired from Chase’s spreadsheet. */
  gross: number | null
  notes?: string
}

export interface WeeklyTaxExportDraft {
  weekNumber: number
  weekStart: string
  weekEnd: string
  lines: WeeklyTaxLine[]
  /** Visits considered for the week (non-canceled). */
  sourceVisits: Visit[]
}

export type TaxExportBlockReason =
  | 'rates_incomplete'
  | 'no_visits'
  | 'not_implemented'

export interface TaxExportGate {
  ready: boolean
  reason: TaxExportBlockReason | null
  message: string
}

/**
 * Seam for Chase’s custom rate card. Implementations must not invent
 * standard pricing — only client-specific rates from the spreadsheet.
 */
export interface RateCardLookup {
  /** True once every required custom rate is present. */
  isComplete(): boolean
  /** Human status for the Tax export panel. */
  statusMessage(): string
  /**
   * Resolve a charged amount for a visit. Return null when the rate is
   * still unknown — never invent a fallback price.
   */
  amountForVisit(visit: Visit): number | null
}

export interface WeeklyTaxExportBuildInput {
  weekNumber: number
  visits: Visit[]
  householdNameById: Record<string, string>
  /** Injected rate card — defaults to the incomplete stub. */
  rates?: RateCardLookup
  year?: number
}

export type ServiceKey = ServiceType | string

export interface WeekBounds {
  weekNumber: number
  startKey: string
  endKey: string
  dayOffsets: Record<DayId, number>
}
