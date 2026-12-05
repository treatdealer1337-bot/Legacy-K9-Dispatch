/**
 * Parse + validate Chase’s income foundation CSV.
 */

import {
  INCOME_CSV_HEADERS,
  INCOME_SERVICE_TO_PORTAL,
  type IncomeCsvHeader,
  type IncomeCsvParseResult,
  type IncomeCsvRow,
  type IncomeCsvService,
  type IncomeCsvValidationIssue,
  type HolidayRateFlag,
} from './types'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ',') {
      cells.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  cells.push(cur)
  return cells
}

function parsePetNames(pets: string): string[] {
  const trimmed = pets.trim()
  if (!trimmed) return []
  return trimmed
    .split(/\s*;\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
}

function isValidCalendarDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, m! - 1, d!))
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m! - 1 &&
    dt.getUTCDate() === d
  )
}

/**
 * Parse a full CSV string. Invalid data rows are collected in `failures`
 * and skipped from `rows` — never invent amounts or services.
 */
export function parseIncomeCsv(text: string): IncomeCsvParseResult {
  const failures: IncomeCsvValidationIssue[] = []
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const lines = normalized.split('\n').filter((line, idx, arr) => {
    // Keep blank mid-file lines as failures; drop trailing empty.
    if (line.trim() !== '') return true
    return idx < arr.length - 1 && arr.slice(idx + 1).some((l) => l.trim())
  })

  if (lines.length === 0) {
    return {
      rows: [],
      failures: [{ rowNumber: 1, field: 'row', message: 'CSV is empty' }],
      headerOk: false,
    }
  }

  const headerCells = splitCsvLine(lines[0]!).map((c) => c.trim().toLowerCase())
  const expected = [...INCOME_CSV_HEADERS]
  const headerOk =
    headerCells.length === expected.length &&
    expected.every((h, i) => headerCells[i] === h)

  if (!headerOk) {
    failures.push({
      rowNumber: 1,
      field: 'row',
      message: `Expected header ${expected.join(',')}; got ${headerCells.join(',')}`,
    })
    return { rows: [], failures, headerOk: false }
  }

  const rows: IncomeCsvRow[] = []

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!
    const rowNumber = i + 1
    if (!line.trim()) {
      failures.push({
        rowNumber,
        field: 'row',
        message: 'Blank data row',
      })
      continue
    }

    const cells = splitCsvLine(line)
    const raw: Record<string, string> = {}
    for (let c = 0; c < expected.length; c++) {
      raw[expected[c]!] = (cells[c] ?? '').trim()
    }

    const rowFailures: IncomeCsvValidationIssue[] = []

    const date = raw.date ?? ''
    if (!isValidCalendarDate(date)) {
      rowFailures.push({
        rowNumber,
        field: 'date',
        message: `Invalid date "${date}" (need YYYY-MM-DD)`,
        raw,
      })
    }

    const client = raw.client ?? ''
    if (!client) {
      rowFailures.push({
        rowNumber,
        field: 'client',
        message: 'client is required',
        raw,
      })
    }

    const serviceRaw = (raw.service ?? '') as string
    const service = serviceRaw as IncomeCsvService
    if (!(service in INCOME_SERVICE_TO_PORTAL)) {
      rowFailures.push({
        rowNumber,
        field: 'service',
        message: `service must be walk|pet_sitting (got "${serviceRaw}")`,
        raw,
      })
    }

    const amountRaw = raw.amount ?? ''
    const amount = Number(amountRaw)
    if (
      amountRaw === '' ||
      !Number.isInteger(amount) ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      rowFailures.push({
        rowNumber,
        field: 'amount',
        message: `amount must be whole non-negative dollars (got "${amountRaw}")`,
        raw,
      })
    }

    const holidayRaw = (raw.holiday_rate ?? '').toLowerCase()
    if (holidayRaw !== 'yes' && holidayRaw !== 'no') {
      rowFailures.push({
        rowNumber,
        field: 'holiday_rate',
        message: `holiday_rate must be yes|no (got "${raw.holiday_rate}")`,
        raw,
      })
    }

    if (cells.length !== expected.length) {
      rowFailures.push({
        rowNumber,
        field: 'row',
        message: `Expected ${expected.length} columns, got ${cells.length}`,
        raw,
      })
    }

    if (rowFailures.length > 0) {
      failures.push(...rowFailures)
      continue
    }

    const pets = raw.pets ?? ''
    rows.push({
      rowNumber,
      date,
      client,
      pets,
      service,
      amount,
      holidayRate: holidayRaw as HolidayRateFlag,
      petNames: parsePetNames(pets),
    })
  }

  return { rows, failures, headerOk: true }
}

export function incomeCsvHeaderList(): IncomeCsvHeader[] {
  return [...INCOME_CSV_HEADERS]
}
