/**
 * Rate-card seam for weekly tax export (LH-13 / LH-14).
 *
 * Chase will supply a spreadsheet of custom client rates. Until that lands,
 * this module stays incomplete on purpose — no invented dollar amounts.
 */

import type { Visit } from '../../types'
import type { RateCardLookup } from './types'

/**
 * Placeholder until the spreadsheet is ingested.
 * Replace / wrap this with a real lookup; keep `isComplete()` false until
 * every required custom rate is present.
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

/** Singleton incomplete card used by the scaffold. */
export const incompleteRateCard: RateCardLookup = new IncompleteRateCard()

/**
 * Future entry point: load Chase’s spreadsheet-derived rates.
 * Intentionally unimplemented — do not hard-code a rate table here.
 */
export function loadRateCardFromSpreadsheet(
  _source: unknown,
): RateCardLookup {
  throw new Error(
    'loadRateCardFromSpreadsheet: not implemented — wire after Chase’s rates spreadsheet arrives (LH-14).',
  )
}
