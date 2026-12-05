/**
 * Weekly tax export builder (LH-13 scaffold).
 *
 * Collects week structure and visit buckets without applying prices until
 * the rate card seam reports complete.
 */

import {
  mondayKeyOfIsoWeek,
  serviceLabelForVisit,
} from '../earnings'
import type { Visit } from '../../types'
import { incompleteRateCard } from './rates'
import type {
  TaxExportGate,
  WeeklyTaxExportBuildInput,
  WeeklyTaxExportDraft,
  WeeklyTaxLine,
} from './types'

function addDaysKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d! + days))
  return date.toISOString().slice(0, 10)
}

function weekBounds(weekNumber: number, year: number) {
  const startKey = mondayKeyOfIsoWeek(year, weekNumber)
  return {
    weekNumber,
    startKey,
    endKey: addDaysKey(startKey, 6),
  }
}

function serviceKey(visit: Visit): string {
  return visit.serviceId ?? visit.serviceType
}

/**
 * Gate for CSV download. Ready only when the injected rate card is complete.
 * Handler overrides alone are not enough — full custom rate card required.
 */
export function evaluateTaxExportGate(
  rates = incompleteRateCard,
): TaxExportGate {
  if (!rates.isComplete()) {
    return {
      ready: false,
      reason: 'rates_incomplete',
      message: rates.statusMessage(),
    }
  }
  return {
    ready: true,
    reason: null,
    message: 'Custom rates are complete — weekly tax CSV export is available.',
  }
}

/**
 * Structural weekly draft: visit counts by household × service.
 * Gross stays null while rates are incomplete (never invents amounts).
 */
export function buildWeeklyTaxExportDraft(
  input: WeeklyTaxExportBuildInput,
): WeeklyTaxExportDraft {
  const rates = input.rates ?? incompleteRateCard
  const year =
    input.year ??
    Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        year: 'numeric',
      }).format(new Date()),
    )
  const bounds = weekBounds(input.weekNumber, year)
  const sourceVisits = input.visits.filter(
    (v) =>
      v.weekNumber === input.weekNumber && v.status !== 'canceled',
  )

  const buckets = new Map<
    string,
    { visit: Visit; count: number; amounts: (number | null)[] }
  >()

  for (const visit of sourceVisits) {
    const key = `${visit.householdId}::${serviceKey(visit)}`
    const existing = buckets.get(key)
    const amount = rates.amountForVisit(visit)
    if (existing) {
      existing.count += 1
      existing.amounts.push(amount)
    } else {
      buckets.set(key, {
        visit,
        count: 1,
        amounts: [amount],
      })
    }
  }

  const ratesReady = rates.isComplete()
  const lines: WeeklyTaxLine[] = [...buckets.values()]
    .sort((a, b) => {
      const nameA =
        input.householdNameById[a.visit.householdId] ?? a.visit.householdId
      const nameB =
        input.householdNameById[b.visit.householdId] ?? b.visit.householdId
      return (
        nameA.localeCompare(nameB) ||
        serviceKey(a.visit).localeCompare(serviceKey(b.visit))
      )
    })
    .map(({ visit, count, amounts }) => {
      let gross: number | null = null
      if (ratesReady && amounts.every((a) => a != null)) {
        gross = amounts.reduce<number>((sum, a) => sum + (a as number), 0)
      }
      return {
        weekNumber: bounds.weekNumber,
        weekStart: bounds.startKey,
        weekEnd: bounds.endKey,
        householdId: visit.householdId,
        householdName:
          input.householdNameById[visit.householdId] ?? visit.householdId,
        serviceId: serviceKey(visit),
        serviceLabel: serviceLabelForVisit(visit),
        visitCount: count,
        gross,
        notes: ratesReady
          ? undefined
          : 'Gross deferred — awaiting custom rate card',
      }
    })

  return {
    weekNumber: bounds.weekNumber,
    weekStart: bounds.startKey,
    weekEnd: bounds.endKey,
    lines,
    sourceVisits,
  }
}
