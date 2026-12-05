/**
 * Derive per-client custom visit rates from validated income rows.
 * Uses mode of non-holiday amounts; never invents a standard price.
 */

import type { PortalServiceId } from '../../client/services'
import type { Household } from '../../types'
import {
  emptyRateCard,
  type ClientVisitRateCard,
} from '../clientRates'
import {
  incomeStubHouseholdId,
  matchIncomeClientToHousehold,
} from './match'
import {
  INCOME_SERVICE_TO_PORTAL,
  type DerivedClientRates,
  type DerivedClientServiceRate,
  type IncomeCsvRow,
  type IncomeImportSummary,
} from './types'

function mode(values: number[]): number | null {
  if (values.length === 0) return null
  const counts = new Map<number, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  let best = values[0]!
  let bestCount = 0
  for (const [amount, count] of counts) {
    if (count > bestCount || (count === bestCount && amount < best)) {
      best = amount
      bestCount = count
    }
  }
  return best
}

function uniqueSorted(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b)
}

/**
 * Build modular visit-rate cards from income rows (custom rates only).
 */
export function deriveClientRatesFromIncome(
  rows: IncomeCsvRow[],
  directory: Pick<Household, 'id' | 'name' | 'defaultService'>[],
): DerivedClientRates[] {
  const byClient = new Map<string, IncomeCsvRow[]>()
  for (const row of rows) {
    const list = byClient.get(row.client) ?? []
    list.push(row)
    byClient.set(row.client, list)
  }

  const derived: DerivedClientRates[] = []

  for (const [client, clientRows] of [...byClient.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const match = matchIncomeClientToHousehold(client, directory)
    const householdId = match.householdId
    const services: DerivedClientRates['services'] = {}

    const byService = new Map<PortalServiceId, IncomeCsvRow[]>()
    for (const row of clientRows) {
      const serviceId = INCOME_SERVICE_TO_PORTAL[row.service]
      const list = byService.get(serviceId) ?? []
      list.push(row)
      byService.set(serviceId, list)
    }

    const visitRates: ClientVisitRateCard = emptyRateCard()

    for (const [serviceId, serviceRows] of byService) {
      const regular = serviceRows
        .filter((r) => r.holidayRate === 'no')
        .map((r) => r.amount)
      const holiday = serviceRows
        .filter((r) => r.holidayRate === 'yes')
        .map((r) => r.amount)
      // Prefer non-holiday mode; fall back to holiday-only clients.
      const amount = mode(regular.length > 0 ? regular : holiday)
      if (amount == null) continue
      const holidayAmount = mode(holiday) ?? undefined
      const line: DerivedClientServiceRate = {
        serviceId,
        amount,
        holidayAmount:
          holidayAmount != null && holidayAmount !== amount
            ? holidayAmount
            : holidayAmount,
        sampleCount: regular.length > 0 ? regular.length : holiday.length,
        holidaySampleCount: holiday.length,
        amountSpread: uniqueSorted(
          regular.length > 0 ? regular : [...regular, ...holiday],
        ),
      }
      if (regular.length > 0) {
        line.amountSpread = uniqueSorted(regular)
      }
      services[serviceId] = line
      visitRates[serviceId] = {
        serviceId,
        amount,
        status: 'set',
      }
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

/** Apply derived rate cards onto directory households (immutable). */
export function applyIncomeRatesToDirectory(
  directory: Household[],
  derived: DerivedClientRates[],
): Household[] {
  const byHousehold = new Map<string, DerivedClientRates>()
  for (const d of derived) {
    if (!d.householdId) continue
    byHousehold.set(d.householdId, d)
  }

  return directory.map((hh) => {
    const d = byHousehold.get(hh.id)
    if (!d) return hh
    const visitRates: ClientVisitRateCard = {
      ...(hh.visitRates ?? emptyRateCard()),
      ...d.visitRates,
    }
    // Mirror default-service line onto legacy typical fields.
    const defaultKey =
      (hh.defaultService as PortalServiceId | undefined) ?? 'walk'
    const defaultLine =
      visitRates[defaultKey as PortalServiceId] ??
      visitRates.walk ??
      visitRates.pet_sit
    const typical =
      defaultLine?.status === 'set'
        ? {
            typicalPrice: defaultLine.amount ?? 0,
            typicalPriceStatus: 'set' as const,
          }
        : {}

    return {
      ...hh,
      visitRates,
      ...typical,
    }
  })
}

/**
 * Stub households for unmatched income clients so Directory / rates can show them.
 */
export function stubHouseholdsForUnmatched(
  derived: DerivedClientRates[],
  directory: Pick<Household, 'id'>[],
): Household[] {
  const existing = new Set(directory.map((h) => h.id))
  const stubs: Household[] = []
  for (const d of derived) {
    if (d.householdId && existing.has(d.householdId)) continue
    if (d.householdId && !existing.has(d.householdId)) {
      // Alias pointed at missing id — still stub under that id.
      const id = d.householdId
      stubs.push(makeStub(id, d))
      existing.add(id)
      continue
    }
    const id = incomeStubHouseholdId(d.client)
    if (existing.has(id)) continue
    stubs.push(makeStub(id, d))
    existing.add(id)
    d.householdId = id
    d.matchNote = (d.matchNote ? d.matchNote + '; ' : '') + 'stub household'
  }
  return stubs
}

function makeStub(id: string, d: DerivedClientRates): Household {
  const primary =
    d.visitRates.walk?.status === 'set'
      ? 'walk'
      : d.visitRates.pet_sit?.status === 'set'
        ? 'pet_sit'
        : 'walk'
  const amount =
    d.visitRates[primary as PortalServiceId]?.amount ??
    d.visitRates.walk?.amount ??
    d.visitRates.pet_sit?.amount
  return {
    id,
    name: d.client,
    pets: [],
    ownerName: '',
    contactName: d.client,
    address: { line1: 'TBD', city: 'Woodbridge', state: 'VA' },
    classification: 'occasional',
    defaultService: primary === 'pet_sit' ? 'pet_sit' : 'walk',
    handlerRestrictions: [],
    visitRates: d.visitRates,
    ...(amount != null
      ? { typicalPrice: amount, typicalPriceStatus: 'set' as const }
      : {}),
    notes: 'Income CSV stub — unmatched directory name; exact client label preserved.',
  }
}

export function summarizeIncomeImport(
  sourceLabel: string,
  rows: IncomeCsvRow[],
  failures: { length: number },
  derived: DerivedClientRates[],
): IncomeImportSummary {
  const dates = rows.map((r) => r.date).sort()
  const unmatched = derived
    .filter((d) => !d.householdId || d.householdId.startsWith('hh-income-'))
    .map((d) => d.client)
  const rateConflictClients = derived
    .filter((d) =>
      Object.values(d.services).some(
        (s) => s && s.amountSpread.length > 1,
      ),
    )
    .map((d) => d.client)

  return {
    sourceLabel,
    rowCount: rows.length,
    failureCount: failures.length,
    clientCount: derived.length,
    matchedHouseholds: derived.filter(
      (d) => d.householdId && !d.householdId.startsWith('hh-income-'),
    ).length,
    unmatchedClients: unmatched,
    rateConflictClients,
    dateStart: dates[0] ?? null,
    dateEnd: dates[dates.length - 1] ?? null,
    walkRows: rows.filter((r) => r.service === 'walk').length,
    petSittingRows: rows.filter((r) => r.service === 'pet_sitting').length,
    holidayRows: rows.filter((r) => r.holidayRate === 'yes').length,
    totalGross: rows.reduce((sum, r) => sum + r.amount, 0),
  }
}
