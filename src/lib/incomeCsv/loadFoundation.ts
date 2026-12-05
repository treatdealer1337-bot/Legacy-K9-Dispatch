/**
 * Apply generated income foundation data onto the live directory + tax card.
 */

import {
  incomeFoundationDerived,
  incomeFoundationFailures,
  incomeFoundationHistory,
  incomeFoundationSummary,
  INCOME_FOUNDATION_SOURCE,
} from '../../data/incomeFoundation'
import type { Household } from '../../types'
import { emptyRateCard } from '../clientRates'
import type { RateCardLookup } from '../taxExport/types'
import {
  applyIncomeRatesToDirectory,
  stubHouseholdsForUnmatched,
} from './deriveRates'
import { incomeHistoryAsVisits } from './history'
import { buildIncomeFoundationRateCard } from './rateCard'
import type { DerivedClientRates } from './types'

function cloneDerived(): DerivedClientRates[] {
  return structuredClone(incomeFoundationDerived)
}

/**
 * Merge income-foundation rates + stubs into directory; build tax rate card
 * and history visits for earnings.
 */
export function loadIncomeFoundationOntoDirectory(directory: Household[]): {
  directory: Household[]
  derived: DerivedClientRates[]
  rates: RateCardLookup
  historyVisits: ReturnType<typeof incomeHistoryAsVisits>
  summary: typeof incomeFoundationSummary
  failures: typeof incomeFoundationFailures
  source: typeof INCOME_FOUNDATION_SOURCE
} {
  const derived = cloneDerived()
  // Ensure visitRates objects are proper ClientVisitRateCard shapes.
  for (const d of derived) {
    d.visitRates = { ...(d.visitRates ?? emptyRateCard()) }
  }
  const stubs = stubHouseholdsForUnmatched(derived, directory)
  // Avoid duplicate stubs already present from a prior merge.
  const existingIds = new Set(directory.map((h) => h.id))
  const newStubs = stubs.filter((s) => !existingIds.has(s.id))
  const withStubs = [...directory, ...newStubs]
  const applied = applyIncomeRatesToDirectory(withStubs, derived)
  const rates = buildIncomeFoundationRateCard(derived, applied)
  return {
    directory: applied,
    derived,
    rates,
    historyVisits: incomeHistoryAsVisits(incomeFoundationHistory),
    summary: incomeFoundationSummary,
    failures: incomeFoundationFailures,
    source: INCOME_FOUNDATION_SOURCE,
  }
}

export {
  incomeFoundationDerived,
  incomeFoundationFailures,
  incomeFoundationHistory,
  incomeFoundationSummary,
  INCOME_FOUNDATION_SOURCE,
}
