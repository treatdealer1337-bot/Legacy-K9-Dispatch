/**
 * Income foundation CSV → custom rates + earnings/tax history.
 *
 * Modular seam for LH-37. Feeds LH-14 visit rates and LH-13 tax export.
 */

export {
  INCOME_CSV_HEADERS,
  INCOME_SERVICE_TO_PORTAL,
  type DerivedClientRates,
  type DerivedClientServiceRate,
  type HolidayRateFlag,
  type IncomeCsvHeader,
  type IncomeCsvParseResult,
  type IncomeCsvRow,
  type IncomeCsvService,
  type IncomeCsvValidationIssue,
  type IncomeHistoryEntry,
  type IncomeImportSummary,
} from './types'

export { parseIncomeCsv, incomeCsvHeaderList } from './parse'

export {
  INCOME_CLIENT_HOUSEHOLD_ALIASES,
  incomeStubHouseholdId,
  matchIncomeClientToHousehold,
  normalizeClientLabel,
} from './match'

export {
  applyIncomeRatesToDirectory,
  deriveClientRatesFromIncome,
  stubHouseholdsForUnmatched,
  summarizeIncomeImport,
} from './deriveRates'

export {
  buildIncomeHistory,
  incomeEntryWeekMonday,
  incomeEntryWeekNumber,
  incomeHistoryAsVisits,
  incomeHistoryGrossInRange,
} from './history'

export {
  IncomeFoundationRateCard,
  buildIncomeFoundationRateCard,
} from './rateCard'

export { loadIncomeFoundationOntoDirectory } from './loadFoundation'

import type { Household } from '../../types'
import type { RateCardLookup } from '../taxExport/types'
import {
  applyIncomeRatesToDirectory,
  deriveClientRatesFromIncome,
  stubHouseholdsForUnmatched,
  summarizeIncomeImport,
} from './deriveRates'
import { buildIncomeHistory, incomeHistoryAsVisits } from './history'
import { parseIncomeCsv } from './parse'
import { buildIncomeFoundationRateCard } from './rateCard'
import type {
  DerivedClientRates,
  IncomeHistoryEntry,
  IncomeImportSummary,
  IncomeCsvValidationIssue,
} from './types'

export interface IncomeFoundationBundle {
  directory: Household[]
  derived: DerivedClientRates[]
  history: IncomeHistoryEntry[]
  historyVisits: ReturnType<typeof incomeHistoryAsVisits>
  rates: RateCardLookup
  summary: IncomeImportSummary
  failures: IncomeCsvValidationIssue[]
}

/**
 * Full import pipeline: parse → derive rates → stub unmatched → apply →
 * history + tax rate card.
 */
export function importIncomeFoundation(
  csvText: string,
  directory: Household[],
  sourceLabel = 'legacy_k9_income_foundation.csv',
): IncomeFoundationBundle {
  const parsed = parseIncomeCsv(csvText)
  const derived = deriveClientRatesFromIncome(parsed.rows, directory)
  const stubs = stubHouseholdsForUnmatched(derived, directory)
  // Re-link stubs onto derived (stub helper mutates householdId).
  const withStubs = [...directory, ...stubs]
  const applied = applyIncomeRatesToDirectory(withStubs, derived)
  const history = buildIncomeHistory(parsed.rows, derived)
  const rates = buildIncomeFoundationRateCard(derived, applied)
  const summary = summarizeIncomeImport(
    sourceLabel,
    parsed.rows,
    parsed.failures,
    derived,
  )
  return {
    directory: applied,
    derived,
    history,
    historyVisits: incomeHistoryAsVisits(history),
    rates,
    summary,
    failures: parsed.failures,
  }
}
