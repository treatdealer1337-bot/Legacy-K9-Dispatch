/**
 * Income foundation CSV shapes (Chase schema).
 * One row per paid visit or sitting day.
 */

import type { PortalServiceId } from '../../client/services'
import type { ClientVisitRateCard } from '../clientRates'

export const INCOME_CSV_HEADERS = [
  'date',
  'client',
  'pets',
  'service',
  'amount',
  'holiday_rate',
] as const

export type IncomeCsvHeader = (typeof INCOME_CSV_HEADERS)[number]

/** CSV service column → portal catalog id. */
export const INCOME_SERVICE_TO_PORTAL = {
  walk: 'walk',
  pet_sitting: 'pet_sit',
} as const satisfies Record<string, PortalServiceId>

export type IncomeCsvService = keyof typeof INCOME_SERVICE_TO_PORTAL

export type HolidayRateFlag = 'yes' | 'no'

export interface IncomeCsvRow {
  /** 1-based spreadsheet row (header = 1). */
  rowNumber: number
  date: string
  client: string
  pets: string
  service: IncomeCsvService
  amount: number
  holidayRate: HolidayRateFlag
  /** Parsed pet names (`; `-separated); empty when blank. */
  petNames: string[]
}

export interface IncomeCsvValidationIssue {
  rowNumber: number
  field?: IncomeCsvHeader | 'row'
  message: string
  raw?: Record<string, string>
}

export interface IncomeCsvParseResult {
  rows: IncomeCsvRow[]
  failures: IncomeCsvValidationIssue[]
  headerOk: boolean
}

/** Derived custom rate for one client × portal service. */
export interface DerivedClientServiceRate {
  serviceId: PortalServiceId
  /** Mode of non-holiday amounts (whole dollars). */
  amount: number
  /** Mode of holiday amounts when any holiday rows exist. */
  holidayAmount?: number
  sampleCount: number
  holidaySampleCount: number
  /** Distinct non-holiday amounts seen (for import report). */
  amountSpread: number[]
}

export interface DerivedClientRates {
  /** Exact CSV client string. */
  client: string
  /** Matched directory household id, when found. */
  householdId: string | null
  matchNote?: string
  services: Partial<Record<PortalServiceId, DerivedClientServiceRate>>
  visitRates: ClientVisitRateCard
}

export interface IncomeHistoryEntry {
  date: string
  client: string
  householdId: string | null
  pets: string
  petNames: string[]
  service: IncomeCsvService
  serviceId: PortalServiceId
  amount: number
  holidayRate: boolean
  rowNumber: number
}

export interface IncomeImportSummary {
  sourceLabel: string
  rowCount: number
  failureCount: number
  clientCount: number
  matchedHouseholds: number
  unmatchedClients: string[]
  rateConflictClients: string[]
  dateStart: string | null
  dateEnd: string | null
  walkRows: number
  petSittingRows: number
  holidayRows: number
  totalGross: number
}
