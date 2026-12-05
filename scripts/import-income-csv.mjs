/**
 * Import Chase’s income foundation CSV → src/data/incomeFoundation.ts
 *
 * Usage:
 *   node scripts/import-income-csv.mjs [path-to-csv]
 *
 * Defaults to scripts/fixtures/legacy_k9_income_foundation.csv
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const DEFAULT_CSV = resolve(
  root,
  'scripts/fixtures/legacy_k9_income_foundation.csv',
)
const STORE_LATEST = resolve(
  '/cursor/stores/bc-c626fa53-e98e-4b6b-bf20-27bd6bb3d004/uploads/legacy_k9_income_foundation (2).csv',
)
const STORE_FALLBACK = resolve(
  '/cursor/stores/bc-c626fa53-e98e-4b6b-bf20-27bd6bb3d004/uploads/legacy_k9_income_foundation.csv',
)

const ALIASES = {
  "bo's pups": 'hh-bo-s-pups',
  "raquel's crew": 'hh-raquel-s-crew',
  'nico/evee/rohkee': 'hh-nico',
  macy: 'hh-maps-macy-allan',
}

const SERVICE_MAP = { walk: 'walk', pet_sitting: 'pet_sit' }

function norm(s) {
  return String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201a\u201b`]/g, "'")
    .replace(/\ufffd/g, "'")
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*&\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
}

function splitCsvLine(line) {
  const cells = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i += 1
        } else inQuotes = false
      } else cur += ch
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

function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  )
}

function parseCsv(text) {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const lines = normalized.split('\n').filter((line, idx, arr) => {
    if (line.trim() !== '') return true
    return idx < arr.length - 1 && arr.slice(idx + 1).some((l) => l.trim())
  })
  const failures = []
  const expected = [
    'date',
    'client',
    'pets',
    'service',
    'amount',
    'holiday_rate',
  ]
  if (!lines.length) {
    return {
      rows: [],
      failures: [{ rowNumber: 1, message: 'CSV is empty' }],
    }
  }
  const header = splitCsvLine(lines[0]).map((c) => c.trim().toLowerCase())
  if (
    header.length !== expected.length ||
    expected.some((h, i) => header[i] !== h)
  ) {
    return {
      rows: [],
      failures: [
        {
          rowNumber: 1,
          message: `Bad header: ${header.join(',')}`,
        },
      ],
    }
  }
  const rows = []
  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1
    const line = lines[i]
    if (!line.trim()) {
      failures.push({ rowNumber, message: 'Blank data row' })
      continue
    }
    const cells = splitCsvLine(line)
    const raw = Object.fromEntries(
      expected.map((h, idx) => [h, (cells[idx] ?? '').trim()]),
    )
    const errs = []
    if (!isValidDate(raw.date)) errs.push(`date "${raw.date}"`)
    if (!raw.client) errs.push('client required')
    if (!(raw.service in SERVICE_MAP)) errs.push(`service "${raw.service}"`)
    const amount = Number(raw.amount)
    if (
      raw.amount === '' ||
      !Number.isInteger(amount) ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      errs.push(`amount "${raw.amount}"`)
    }
    const hol = raw.holiday_rate.toLowerCase()
    if (hol !== 'yes' && hol !== 'no') errs.push(`holiday_rate "${raw.holiday_rate}"`)
    if (cells.length !== expected.length) errs.push(`cols ${cells.length}`)
    if (errs.length) {
      failures.push({
        rowNumber,
        message: errs.join('; '),
        client: raw.client,
      })
      continue
    }
    rows.push({
      rowNumber,
      date: raw.date,
      client: raw.client,
      pets: raw.pets,
      service: raw.service,
      amount,
      holidayRate: hol,
      petNames: raw.pets
        ? raw.pets
            .split(/\s*;\s*/)
            .map((p) => p.trim())
            .filter(Boolean)
        : [],
    })
  }
  return { rows, failures }
}

function loadDirectoryPairs() {
  const files = [
    'src/data/directory.ts',
    'src/data/archiveHouseholds.ts',
    'src/data/mapsPlaceholders.ts',
  ]
  const pairs = []
  for (const rel of files) {
    const text = readFileSync(resolve(root, rel), 'utf8')
    const re =
      /id:\s*'(hh-[^']+)'\s*,\s*\n\s*(?:\/\*[\s\S]*?\*\/\s*)?name:\s*((?:'[^']*'|"[^"]*"))/g
    let m
    while ((m = re.exec(text))) {
      pairs.push({ id: m[1], name: m[2].slice(1, -1) })
    }
  }
  return pairs
}

function matchClient(client, pairs) {
  const key = norm(client)
  if (ALIASES[key]) {
    return { householdId: ALIASES[key], note: 'alias' }
  }
  const hits = pairs.filter((p) => norm(p.name) === key)
  if (hits.length === 1) return { householdId: hits[0].id }
  if (hits.length > 1) {
    return { householdId: hits[0].id, note: 'ambiguous' }
  }
  if (key.includes('wini')) {
    const soft = pairs.filter(
      (p) => norm(p.name) === key.replace(/wini/g, 'winnie'),
    )
    if (soft.length === 1) {
      return { householdId: soft[0].id, note: 'wini→winnie' }
    }
  }
  return { householdId: null, note: 'unmatched' }
}

function stubId(client) {
  const slug = norm(client)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `hh-income-${slug || 'unknown'}`
}

function mode(values) {
  if (!values.length) return null
  const counts = new Map()
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1)
  let best = values[0]
  let bestCount = 0
  for (const [amount, count] of counts) {
    if (count > bestCount || (count === bestCount && amount < best)) {
      best = amount
      bestCount = count
    }
  }
  return best
}

function derive(rows, pairs) {
  const byClient = new Map()
  for (const row of rows) {
    const list = byClient.get(row.client) || []
    list.push(row)
    byClient.set(row.client, list)
  }
  const derived = []
  for (const client of [...byClient.keys()].sort()) {
    const clientRows = byClient.get(client)
    const match = matchClient(client, pairs)
    let householdId = match.householdId
    const services = {}
    const visitRates = {}
    const byService = new Map()
    for (const row of clientRows) {
      const sid = SERVICE_MAP[row.service]
      const list = byService.get(sid) || []
      list.push(row)
      byService.set(sid, list)
    }
    for (const [serviceId, serviceRows] of byService) {
      const regular = serviceRows
        .filter((r) => r.holidayRate === 'no')
        .map((r) => r.amount)
      const holiday = serviceRows
        .filter((r) => r.holidayRate === 'yes')
        .map((r) => r.amount)
      const amount = mode(regular.length ? regular : holiday)
      if (amount == null) continue
      const holidayAmount = mode(holiday)
      const spread = [...new Set(regular.length ? regular : holiday)].sort(
        (a, b) => a - b,
      )
      services[serviceId] = {
        serviceId,
        amount,
        holidayAmount:
          holidayAmount != null && holidayAmount !== amount
            ? holidayAmount
            : holidayAmount ?? undefined,
        sampleCount: (regular.length ? regular : holiday).length,
        holidaySampleCount: holiday.length,
        amountSpread: spread,
      }
      visitRates[serviceId] = { serviceId, amount, status: 'set' }
    }
    if (!householdId) {
      householdId = stubId(client)
      match.note = (match.note ? match.note + '; ' : '') + 'stub'
    }
    derived.push({
      client,
      householdId,
      matchNote: match.note,
      services,
      visitRates,
    })
  }
  return derived
}

function buildHistory(rows, derived) {
  const map = new Map(derived.map((d) => [d.client, d.householdId]))
  return rows.map((row) => ({
    date: row.date,
    client: row.client,
    householdId: map.get(row.client) || null,
    pets: row.pets,
    petNames: row.petNames,
    service: row.service,
    serviceId: SERVICE_MAP[row.service],
    amount: row.amount,
    holidayRate: row.holidayRate === 'yes',
    rowNumber: row.rowNumber,
  }))
}

function summarize(sourceLabel, rows, failures, derived) {
  const dates = rows.map((r) => r.date).sort()
  return {
    sourceLabel,
    rowCount: rows.length,
    failureCount: failures.length,
    clientCount: derived.length,
    matchedHouseholds: derived.filter(
      (d) => d.householdId && !String(d.householdId).startsWith('hh-income-'),
    ).length,
    unmatchedClients: derived
      .filter((d) => String(d.householdId || '').startsWith('hh-income-'))
      .map((d) => d.client),
    rateConflictClients: derived
      .filter((d) =>
        Object.values(d.services).some((s) => s && s.amountSpread.length > 1),
      )
      .map((d) => d.client),
    dateStart: dates[0] || null,
    dateEnd: dates[dates.length - 1] || null,
    walkRows: rows.filter((r) => r.service === 'walk').length,
    petSittingRows: rows.filter((r) => r.service === 'pet_sitting').length,
    holidayRows: rows.filter((r) => r.holidayRate === 'yes').length,
    totalGross: rows.reduce((sum, r) => sum + r.amount, 0),
  }
}

function pickCsvPath(argvPath) {
  if (argvPath && existsSync(argvPath)) return argvPath
  if (existsSync(STORE_LATEST)) return STORE_LATEST
  if (existsSync(STORE_FALLBACK)) return STORE_FALLBACK
  if (existsSync(DEFAULT_CSV)) return DEFAULT_CSV
  throw new Error('No income CSV found')
}

function main() {
  const csvPath = pickCsvPath(process.argv[2] ? resolve(process.argv[2]) : null)
  const sourceLabel = csvPath.split('/').pop()
  console.log('Reading', csvPath)
  const { rows, failures } = parseCsv(readFileSync(csvPath, 'utf8'))
  const pairs = loadDirectoryPairs()
  console.log('Directory households:', pairs.length)
  const derived = derive(rows, pairs)
  const history = buildHistory(rows, derived)
  const summary = summarize(sourceLabel, rows, failures, derived)

  // Keep fixture in sync when importing from store uploads.
  if (csvPath !== DEFAULT_CSV) {
    writeFileSync(DEFAULT_CSV, readFileSync(csvPath))
    console.log('Updated fixture', DEFAULT_CSV)
  }

  const outPath = resolve(root, 'src/data/incomeFoundation.ts')
  const reportPath = resolve(root, 'scripts/fixtures/income-import-report.json')

  const file = `/**
 * AUTO-GENERATED by scripts/import-income-csv.mjs — do not edit by hand.
 * Source: ${sourceLabel}
 * Rows imported: ${summary.rowCount} · failures: ${summary.failureCount}
 */
import type {
  DerivedClientRates,
  IncomeHistoryEntry,
  IncomeImportSummary,
  IncomeCsvValidationIssue,
} from '../lib/incomeCsv'

export const INCOME_FOUNDATION_SOURCE = ${JSON.stringify(sourceLabel)} as const

export const incomeFoundationSummary: IncomeImportSummary = ${JSON.stringify(summary, null, 2)}

export const incomeFoundationFailures: IncomeCsvValidationIssue[] = ${JSON.stringify(failures, null, 2)}

export const incomeFoundationDerived: DerivedClientRates[] = ${JSON.stringify(derived, null, 2)}

export const incomeFoundationHistory: IncomeHistoryEntry[] = ${JSON.stringify(history, null, 2)}
`

  writeFileSync(outPath, file)
  writeFileSync(
    reportPath,
    JSON.stringify({ summary, failures, derivedClients: derived.map((d) => ({
      client: d.client,
      householdId: d.householdId,
      matchNote: d.matchNote,
      services: Object.fromEntries(
        Object.entries(d.services).map(([k, v]) => [
          k,
          { amount: v.amount, spread: v.amountSpread, samples: v.sampleCount },
        ]),
      ),
    })) }, null, 2),
  )

  console.log(JSON.stringify(summary, null, 2))
  if (failures.length) {
    console.log('Failures:', failures.length)
    console.log(failures.slice(0, 10))
  }
  console.log('Wrote', outPath)
  console.log('Wrote', reportPath)
  if (failures.length) process.exitCode = 1
}

main()
