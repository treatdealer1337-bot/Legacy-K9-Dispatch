/**
 * Rate-card seam for weekly tax export (LH-13 / LH-14 / LH-37).
 *
 * Custom rates only — no invented dollar amounts. Wire Chase’s income
 * foundation via `loadRateCardFromSpreadsheet`.
 */

import type { Visit } from '../../types'
import type { Household } from '../../types'
import {
  buildIncomeFoundationRateCard,
  type DerivedClientRates,
} from '../incomeCsv'
import type { RateCardLookup } from './types'

/**
 * Placeholder until the spreadsheet / income CSV is ingested.
 * Keep `isComplete()` false — no invented pricing.
 */
export class IncompleteRateCard implements RateCardLookup {
  isComplete(): boolean {
    return false
  }

  statusMessage(): string {
    return 'Waiting on Chase’s custom rate spreadsheet — tax export stays gated until rates are complete. No standard pricing is used.'
  }

  amountForVisit(_visit: Visit): number | null {
    return null
  }
}

/** Singleton incomplete card used when income foundation is not loaded. */
export const incompleteRateCard: RateCardLookup = new IncompleteRateCard()

export type SpreadsheetRateSource = {
  kind: 'income_foundation'
  derived: DerivedClientRates[]
  directory: Household[]
}

/**
 * Load Chase’s spreadsheet-derived rates (income foundation CSV).
 * Throws on unknown source shapes — never silently invents a rate table.
 */
export function loadRateCardFromSpreadsheet(
  source: SpreadsheetRateSource | DerivedClientRates[] | unknown,
  directory?: Household[],
): RateCardLookup {
  if (
    source &&
    typeof source === 'object' &&
    'kind' in source &&
    (source as SpreadsheetRateSource).kind === 'income_foundation'
  ) {
    const s = source as SpreadsheetRateSource
    return buildIncomeFoundationRateCard(s.derived, s.directory)
  }

  if (Array.isArray(source) && directory) {
    return buildIncomeFoundationRateCard(
      source as DerivedClientRates[],
      directory,
    )
  }

  throw new Error(
    'loadRateCardFromSpreadsheet: expected income foundation source { kind: "income_foundation", derived, directory } (LH-37).',
  )
}
