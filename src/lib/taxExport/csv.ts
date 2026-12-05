/**
 * CSV helpers for weekly tax export. Serialization is ready; dollar fill
 * waits on the rate card seam.
 */

import {
  WEEKLY_TAX_CSV_HEADERS,
  type WeeklyTaxExportDraft,
  type WeeklyTaxLine,
} from './types'

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function lineToCells(line: WeeklyTaxLine): string[] {
  return [
    String(line.weekNumber),
    line.weekStart,
    line.weekEnd,
    line.householdId,
    line.householdName,
    line.serviceId,
    line.serviceLabel,
    String(line.visitCount),
    line.gross == null ? '' : String(line.gross),
    line.notes ?? '',
  ]
}

/** Build a CSV string from a draft. Empty gross cells when rates are gated. */
export function weeklyTaxDraftToCsv(draft: WeeklyTaxExportDraft): string {
  const header = WEEKLY_TAX_CSV_HEADERS.join(',')
  const rows = draft.lines.map((line) =>
    lineToCells(line).map(escapeCsvCell).join(','),
  )
  return [header, ...rows].join('\n')
}

export function taxExportFilename(weekNumber: number): string {
  return `legacy-k9-weekly-tax-week-${weekNumber}.csv`
}

/**
 * Trigger a browser download. Call only after the export gate is open.
 */
export function downloadTextFile(
  filename: string,
  contents: string,
  mime = 'text/csv;charset=utf-8',
): void {
  const blob = new Blob([contents], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
