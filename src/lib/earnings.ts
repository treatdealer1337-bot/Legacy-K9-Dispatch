import {
  RATE_PLACEHOLDER,
  getPortalService,
  type PortalServiceId,
} from '../client/services'
import {
  CURRENT_WEEK,
  DISPATCH_TIME_ZONE,
  getTodayDay,
} from '../data/weeks'
import type { OverheadExpense } from './overhead'
import type { DayId, Household, Visit } from '../types'

export { RATE_PLACEHOLDER }

export type EarningsPeriod = 'day' | 'week' | 'month' | 'quarter' | 'year'

export const EARNINGS_PERIODS: { id: EarningsPeriod; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'quarter', label: 'Quarter' },
  { id: 'year', label: 'Year' },
]

const DAY_OFFSET: Record<DayId, number> = {
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
  sun: 6,
}

export interface DateRange {
  startKey: string
  endKey: string
  label: string
}

export interface PeriodTotals {
  period: EarningsPeriod
  range: DateRange
  /** Services charged in period (canceled excluded; uses visit.price as entered). */
  gross: number
  overhead: number
  net: number
  visitCount: number
  /** On-site + drive (when tracked) minutes for charged visits. */
  billableMin: number
  driveMinTracked: number
  /** Gross ÷ hours; null when no billable time. */
  grossPerHour: number | null
  netPerHour: number | null
  chargedVisits: Visit[]
}

export interface HourlyTrendPoint {
  key: string
  label: string
  grossPerHour: number | null
  netPerHour: number | null
  gross: number
  net: number
}

/** True once a handler saved an override (seed dollars alone do not count). */
export function isBookingPriceSet(
  visit: Pick<Visit, 'priceStatus'>,
): boolean {
  return visit.priceStatus === 'set'
}

export function isClientRateSet(
  household: Pick<Household, 'typicalPriceStatus'> &
    Partial<Pick<Household, 'visitRates'>>,
): boolean {
  // Prefer modular rate card (LH-14); fall back to legacy typical flag.
  if (household.typicalPriceStatus === 'set') return true
  const rates = household.visitRates
  if (!rates) return false
  return Object.values(rates).some((line) => line?.status === 'set')
}

/** Format a confirmed handler-entered charge (0 = complimentary). */
export function formatCharge(amount: number): string {
  if (!Number.isFinite(amount)) return RATE_PLACEHOLDER
  if (amount === 0) return '$0 · complimentary'
  if (Number.isInteger(amount)) return `$${amount}`
  return `$${amount.toFixed(2)}`
}

/** Booking price chip — Custom · TBD until override. */
export function formatBookingPrice(
  visit: Pick<Visit, 'price' | 'priceStatus'>,
): string {
  if (!isBookingPriceSet(visit)) return RATE_PLACEHOLDER
  return formatCharge(visit.price)
}

/** Client typical rate — Custom · TBD until override. */
export function formatClientRate(
  household: Pick<Household, 'typicalPrice' | 'typicalPriceStatus'>,
): string {
  if (!isClientRateSet(household)) return RATE_PLACEHOLDER
  return formatCharge(household.typicalPrice ?? 0)
}

export function serviceLabelForVisit(
  visit: Pick<Visit, 'serviceType' | 'serviceId'>,
): string {
  const id = (visit.serviceId ?? visit.serviceType) as PortalServiceId
  const portal = getPortalService(id)
  if (portal) return portal.title
  switch (visit.serviceType) {
    case 'meet_and_greet':
      return 'Meet & greet'
    case 'crew':
      return 'Crew / multi-dog'
    default:
      return visit.serviceType.replace(/_/g, ' ')
  }
}

export function formatMoneyExact(amount: number): string {
  if (!Number.isFinite(amount)) return '—'
  const rounded = Math.round(amount * 100) / 100
  if (Number.isInteger(rounded)) return `$${rounded}`
  return `$${rounded.toFixed(2)}`
}

export function formatPerHour(rate: number | null): string {
  if (rate == null || !Number.isFinite(rate)) return '—'
  return `${formatMoneyExact(rate)}/hr`
}

/** ISO week Monday as YYYY-MM-DD in Eastern-facing calendar keys. */
export function mondayKeyOfIsoWeek(year: number, week: number): string {
  const jan4 = new Date(Date.UTC(year, 0, 4))
  const jan4Day = jan4.getUTCDay() || 7
  const mondayWeek1 = new Date(jan4)
  mondayWeek1.setUTCDate(jan4.getUTCDate() - (jan4Day - 1))
  const monday = new Date(mondayWeek1)
  monday.setUTCDate(mondayWeek1.getUTCDate() + (week - 1) * 7)
  return monday.toISOString().slice(0, 10)
}

export function visitDateKey(
  visit: Pick<Visit, 'weekNumber' | 'day'>,
  year?: number,
): string {
  const y =
    year ??
    Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: DISPATCH_TIME_ZONE,
        year: 'numeric',
      }).format(new Date()),
    )
  const monday = mondayKeyOfIsoWeek(y, visit.weekNumber)
  const [yy, mm, dd] = monday.split('-').map(Number)
  const date = new Date(Date.UTC(yy!, mm! - 1, dd! + DAY_OFFSET[visit.day]))
  return date.toISOString().slice(0, 10)
}

function addDaysKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d! + days))
  return date.toISOString().slice(0, 10)
}

function easternParts(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DISPATCH_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const num = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0)
  return { year: num('year'), month: num('month'), day: num('day') }
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function isoWeekFromKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  )
}

function monthLabel(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * "Now" for earnings: a date inside the dispatch board week (`CURRENT_WEEK`)
 * on today's weekday. Keeps Day/Week/Month totals aligned with seeded
 * schedule data while the board week is frozen.
 */
export function dispatchEarningsNow(wallNow: Date = new Date()): Date {
  const { year } = easternParts(wallNow)
  const weekMonday = mondayKeyOfIsoWeek(year, CURRENT_WEEK)
  const dayKey = addDaysKey(weekMonday, DAY_OFFSET[getTodayDay(wallNow)])
  const [y, m, d] = dayKey.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!, 17, 0, 0))
}

/** Calendar period range derived from `now` (use `dispatchEarningsNow()`). */
export function rangeForPeriod(
  period: EarningsPeriod,
  now: Date = dispatchEarningsNow(),
): DateRange {
  const { year, month, day } = easternParts(now)
  const todayKey = `${year}-${pad2(month)}-${pad2(day)}`
  const todayDay = getTodayDay(now)

  if (period === 'day') {
    return {
      startKey: todayKey,
      endKey: todayKey,
      label: new Date(`${todayKey}T12:00:00`).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    }
  }

  if (period === 'week') {
    const startKey = addDaysKey(todayKey, -DAY_OFFSET[todayDay])
    const weekNum = isoWeekFromKey(startKey)
    return {
      startKey,
      endKey: addDaysKey(startKey, 6),
      label: `Week ${weekNum} · ${startKey}`,
    }
  }

  if (period === 'month') {
    const startKey = `${year}-${pad2(month)}-01`
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return {
      startKey,
      endKey: `${year}-${pad2(month)}-${pad2(lastDay)}`,
      label: monthLabel(year, month),
    }
  }

  if (period === 'quarter') {
    const q = Math.floor((month - 1) / 3) + 1
    const startMonth = (q - 1) * 3 + 1
    const endMonth = startMonth + 2
    const startKey = `${year}-${pad2(startMonth)}-01`
    const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate()
    return {
      startKey,
      endKey: `${year}-${pad2(endMonth)}-${pad2(lastDay)}`,
      label: `Q${q} ${year}`,
    }
  }

  return {
    startKey: `${year}-01-01`,
    endKey: `${year}-12-31`,
    label: String(year),
  }
}

function inRange(dateKey: string, range: DateRange): boolean {
  return dateKey >= range.startKey && dateKey <= range.endKey
}

/**
 * Visits that count toward charged revenue — canceled excluded, and only
 * handler overrides (`priceStatus === 'set'`). TBD bookings stay out of gross.
 */
export function isChargedVisit(visit: Visit): boolean {
  return visit.status !== 'canceled' && isBookingPriceSet(visit)
}

export function billableMinutes(visit: Visit): number {
  const onSite = Math.max(0, visit.durationMin || 0)
  const drive = Math.max(0, visit.driveTimeMin ?? 0)
  return onSite + drive
}

function occurrenceKeys(
  expense: OverheadExpense,
  range: DateRange,
): string[] {
  if (expense.kind === 'one_time') {
    return inRange(expense.date, range) ? [expense.date] : []
  }

  const recurrence = expense.recurrence ?? 'monthly'
  const keys: string[] = []
  let cursor = expense.date
  // Walk forward from start (cap iterations)
  let guard = 0
  while (cursor <= range.endKey && guard < 400) {
    if (cursor >= range.startKey) keys.push(cursor)
    cursor = nextRecurrence(cursor, recurrence)
    guard += 1
  }
  return keys
}

function nextRecurrence(
  dateKey: string,
  recurrence: NonNullable<OverheadExpense['recurrence']>,
): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (recurrence === 'weekly') return addDaysKey(dateKey, 7)
  if (recurrence === 'yearly') {
    return `${y! + 1}-${pad2(m!)}-${pad2(d!)}`
  }
  // monthly — clamp day into next month length
  const nextMonth = m! === 12 ? 1 : m! + 1
  const nextYear = m! === 12 ? y! + 1 : y!
  const last = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate()
  return `${nextYear}-${pad2(nextMonth)}-${pad2(Math.min(d!, last))}`
}

export function overheadInRange(
  expenses: OverheadExpense[],
  range: DateRange,
): { total: number; lines: { expense: OverheadExpense; dateKey: string }[] } {
  const lines: { expense: OverheadExpense; dateKey: string }[] = []
  for (const expense of expenses) {
    for (const dateKey of occurrenceKeys(expense, range)) {
      lines.push({ expense, dateKey })
    }
  }
  const total = lines.reduce((sum, line) => sum + line.expense.amount, 0)
  return { total, lines }
}

export function computePeriodTotals(
  visits: Visit[],
  expenses: OverheadExpense[],
  period: EarningsPeriod,
  now: Date = dispatchEarningsNow(),
): PeriodTotals {
  const range = rangeForPeriod(period, now)
  const year = easternParts(now).year
  const chargedVisits = visits.filter((v) => {
    if (!isChargedVisit(v)) return false
    return inRange(visitDateKey(v, year), range)
  })

  const gross = chargedVisits.reduce((sum, v) => sum + (v.price || 0), 0)
  const billableMin = chargedVisits.reduce(
    (sum, v) => sum + billableMinutes(v),
    0,
  )
  const driveMinTracked = chargedVisits.reduce(
    (sum, v) => sum + Math.max(0, v.driveTimeMin ?? 0),
    0,
  )
  const { total: overhead } = overheadInRange(expenses, range)
  const net = gross - overhead
  const hours = billableMin / 60
  const grossPerHour = hours > 0 ? gross / hours : null
  const netPerHour = hours > 0 ? net / hours : null

  return {
    period,
    range,
    gross,
    overhead,
    net,
    visitCount: chargedVisits.length,
    billableMin,
    driveMinTracked,
    grossPerHour,
    netPerHour,
    chargedVisits,
  }
}

/**
 * Simple trend: last N buckets of the same period grain ending at current.
 * Day → last 7 days; week → last 6 weeks; month → last 6 months;
 * quarter → last 4 quarters; year → last 3 years.
 */
export function computeHourlyTrend(
  visits: Visit[],
  expenses: OverheadExpense[],
  period: EarningsPeriod,
  now: Date = dispatchEarningsNow(),
): HourlyTrendPoint[] {
  const points: HourlyTrendPoint[] = []
  const count =
    period === 'day'
      ? 7
      : period === 'week'
        ? 6
        : period === 'month'
          ? 6
          : period === 'quarter'
            ? 4
            : 3

  for (let i = count - 1; i >= 0; i--) {
    const anchor = shiftPeriodAnchor(period, now, -i)
    const totals = computePeriodTotals(visits, expenses, period, anchor)
    points.push({
      key: totals.range.startKey,
      label: shortTrendLabel(period, totals.range, anchor),
      grossPerHour: totals.grossPerHour,
      netPerHour: totals.netPerHour,
      gross: totals.gross,
      net: totals.net,
    })
  }
  return points
}

function shiftPeriodAnchor(
  period: EarningsPeriod,
  now: Date,
  delta: number,
): Date {
  const { year, month, day } = easternParts(now)
  if (period === 'day') {
    return new Date(Date.UTC(year, month - 1, day + delta, 17, 0, 0))
  }
  if (period === 'week') {
    return new Date(Date.UTC(year, month - 1, day + delta * 7, 17, 0, 0))
  }
  if (period === 'month') {
    return new Date(Date.UTC(year, month - 1 + delta, 15, 17, 0, 0))
  }
  if (period === 'quarter') {
    return new Date(Date.UTC(year, month - 1 + delta * 3, 15, 17, 0, 0))
  }
  return new Date(Date.UTC(year + delta, month - 1, 15, 17, 0, 0))
}

function shortTrendLabel(
  period: EarningsPeriod,
  range: DateRange,
  anchor: Date,
): string {
  if (period === 'day') {
    return new Date(`${range.startKey}T12:00:00`).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'numeric',
      day: 'numeric',
    })
  }
  if (period === 'week') {
    const [, m, d] = range.startKey.split('-')
    return `${m}/${d}`
  }
  if (period === 'month') {
    const { month } = easternParts(anchor)
    return new Date(Date.UTC(2000, month - 1, 1)).toLocaleString('en-US', {
      month: 'short',
      timeZone: 'UTC',
    })
  }
  if (period === 'quarter') {
    return range.label.replace(/(\d{4})$/, '').trim() || range.label
  }
  return range.label
}

/** Stamp inbound drive minutes from snapshot legs onto visits. */
export function driveMinutesByVisitId(
  legs: { fromVisitId: string; toVisitId: string; minutes: number | null; sameStop?: boolean }[],
  homeId: string,
): Map<string, number> {
  const map = new Map<string, number>()
  for (const leg of legs) {
    if (leg.sameStop) continue
    if (leg.toVisitId === homeId) continue
    if (leg.minutes == null || !Number.isFinite(leg.minutes)) continue
    const prev = map.get(leg.toVisitId) ?? 0
    map.set(leg.toVisitId, prev + Math.max(0, Math.round(leg.minutes)))
  }
  return map
}
