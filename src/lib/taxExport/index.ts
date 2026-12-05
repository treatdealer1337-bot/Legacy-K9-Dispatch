/**
 * Weekly tax export module (LH-13 / LH-37).
 *
 * Layout:
 * - `rates.ts` — rate card seam (income foundation / IncompleteRateCard)
 * - `weekly.ts` — week draft + export gate
 * - `csv.ts` — CSV serialize + download helpers
 * - `types.ts` — column contract + line shapes
 *
 * Do not invent tax rates or standard pricing here.
 */

export {
  WEEKLY_TAX_CSV_HEADERS,
  type RateCardLookup,
  type TaxExportBlockReason,
  type TaxExportGate,
  type WeeklyTaxCsvHeader,
  type WeeklyTaxExportBuildInput,
  type WeeklyTaxExportDraft,
  type WeeklyTaxLine,
} from './types'

export {
  IncompleteRateCard,
  incompleteRateCard,
  loadRateCardFromSpreadsheet,
  type SpreadsheetRateSource,
} from './rates'

export {
  buildWeeklyTaxExportDraft,
  evaluateTaxExportGate,
} from './weekly'

export {
  downloadTextFile,
  taxExportFilename,
  weeklyTaxDraftToCsv,
} from './csv'

import { incompleteRateCard } from './rates'
import {
  downloadTextFile,
  taxExportFilename,
  weeklyTaxDraftToCsv,
} from './csv'
import {
  buildWeeklyTaxExportDraft,
  evaluateTaxExportGate,
} from './weekly'
import type {
  WeeklyTaxExportBuildInput,
  WeeklyTaxExportDraft,
} from './types'

/**
 * Build CSV when the rate card is complete. Throws while gated so UI
 * cannot accidentally download a tax file with invented or empty dollars.
 */
export function exportWeeklyTaxCsv(input: WeeklyTaxExportBuildInput): {
  filename: string
  csv: string
  draft: WeeklyTaxExportDraft
} {
  const rates = input.rates ?? incompleteRateCard
  const gate = evaluateTaxExportGate(rates)
  if (!gate.ready) {
    throw new Error(gate.message)
  }
  const draft = buildWeeklyTaxExportDraft({ ...input, rates })
  return {
    filename: taxExportFilename(draft.weekNumber),
    csv: weeklyTaxDraftToCsv(draft),
    draft,
  }
}

/** Browser download helper — no-op path when gate fails (throws). */
export function downloadWeeklyTaxCsv(input: WeeklyTaxExportBuildInput): void {
  const { filename, csv } = exportWeeklyTaxCsv(input)
  downloadTextFile(filename, csv)
}
