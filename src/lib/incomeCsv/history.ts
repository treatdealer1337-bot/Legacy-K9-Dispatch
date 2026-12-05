/**
 * Income foundation history — feeds tax export / earnings period totals.
 */

import type { DayId, Visit } from '../../types'
import { mondayKeyOfIsoWeek } from '../earnings'
import {
  INCOME_SERVICE_TO_PORTAL,
  type IncomeCsvRow,
  type IncomeHistoryEntry,
} from './types'
import type { DerivedClientRates } from './types'

const DAY_BY_OFFSET: DayId[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
]

function isoWeekParts(dateKey: string): { year: number; week: number; day: DayId } {
  const [y, m, d] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  const dayNum = date.getUTCDay() || 7 // Mon=1 … Sun=7
  const day = DAY_BY_OFFSET[dayNum - 1]!
  // ISO week date
  const thursday = new Date(date)
  thursday.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const year = thursday.getUTCFullYear()
  const yearStart = new Date(Date.UTC(year, 0, 1))
  const week = Math.ceil(
    ((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  )
  return { year, week, day }
}

export function buildIncomeHistory(
  rows: IncomeCsvRow[],
  derived: DerivedClientRates[],
): IncomeHistoryEntry[] {
  const householdByClient = new Map(
    derived.map((d) => [d.client, d.householdId] as const),
  )
  return rows.map((row) => ({
    date: row.date,
    client: row.client,
    householdId: householdByClient.get(row.client) ?? null,
    pets: row.pets,
    petNames: row.petNames,
    service: row.service,
    serviceId: INCOME_SERVICE_TO_PORTAL[row.service],
    amount: row.amount,
    holidayRate: row.holidayRate === 'yes',
    rowNumber: row.rowNumber,
  }))
}

/**
 * Project foundation history into Visit-shaped charged bookings so existing
 * earnings / tax-export pipelines can include them without inventing prices.
 */
export function incomeHistoryAsVisits(
  history: IncomeHistoryEntry[],
): Visit[] {
  return history.map((entry, index) => {
    const { week, day } = isoWeekParts(entry.date)
    const householdId =
      entry.householdId ?? `hh-income-unmatched-${entry.rowNumber}`
    return {
      id: `income-${entry.date}-${entry.rowNumber}-${index}`,
      householdId,
      weekNumber: week,
      day,
      timeWindow: 'morning',
      serviceType: entry.serviceId === 'pet_sit' ? 'pet_sit' : 'walk',
      serviceId: entry.serviceId,
      status: 'completed',
      claimedBy: [],
      durationMin: entry.serviceId === 'pet_sit' ? 480 : 30,
      price: entry.amount,
      priceStatus: 'set',
      notes: entry.holidayRate
        ? `Income CSV · holiday · ${entry.client}`
        : `Income CSV · ${entry.client}`,
    }
  })
}

/** Gross for history rows inside an inclusive YYYY-MM-DD range. */
export function incomeHistoryGrossInRange(
  history: IncomeHistoryEntry[],
  startKey: string,
  endKey: string,
): { gross: number; count: number } {
  let gross = 0
  let count = 0
  for (const entry of history) {
    if (entry.date < startKey || entry.date > endKey) continue
    gross += entry.amount
    count += 1
  }
  return { gross, count }
}

/** ISO week number for a history date (Eastern calendar key). */
export function incomeEntryWeekNumber(dateKey: string): number {
  return isoWeekParts(dateKey).week
}

/** Monday key for the ISO week containing dateKey. */
export function incomeEntryWeekMonday(dateKey: string): string {
  const { year, week } = isoWeekParts(dateKey)
  return mondayKeyOfIsoWeek(year, week)
}
