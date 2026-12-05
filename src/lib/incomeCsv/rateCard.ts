/**
 * RateCardLookup backed by income-foundation–derived custom rates.
 */

import type { Visit } from '../../types'
import type { Household } from '../../types'
import { resolveClientServiceRate, isRateSet } from '../clientRates'
import type { RateCardLookup } from '../taxExport/types'
import type { DerivedClientRates } from './types'
import { isPortalServiceId, type PortalServiceId } from '../../client/services'

/**
 * Custom rate card from Chase’s income CSV. Complete once every derived
 * client has at least one set service line — never invents missing amounts.
 */
export class IncomeFoundationRateCard implements RateCardLookup {
  private byHousehold = new Map<string, DerivedClientRates>()
  private directoryById = new Map<string, Household>()
  private readonly derived: DerivedClientRates[]

  constructor(derived: DerivedClientRates[], directory: Household[]) {
    this.derived = derived
    for (const d of derived) {
      if (d.householdId) this.byHousehold.set(d.householdId, d)
    }
    for (const h of directory) this.directoryById.set(h.id, h)
  }

  isComplete(): boolean {
    if (this.derived.length === 0) return false
    return this.derived.every(
      (d) => Object.values(d.visitRates).some((line) => line && isRateSet(line)),
    )
  }

  statusMessage(): string {
    if (!this.isComplete()) {
      return 'Income foundation rates incomplete — tax export stays gated. No standard pricing is used.'
    }
    return `Custom rates loaded from income foundation (${this.derived.length} clients) — weekly tax CSV export is available.`
  }

  amountForVisit(visit: Visit): number | null {
    const serviceId = (visit.serviceId ?? visit.serviceType) as string
    const hh = this.directoryById.get(visit.householdId)
    if (hh) {
      const line = resolveClientServiceRate(hh, serviceId)
      if (line && isRateSet(line) && line.amount != null) {
        // Prefer the booking’s own set price when present (actual charged).
        if (visit.priceStatus === 'set') return visit.price
        return line.amount
      }
    }

    const derived = this.byHousehold.get(visit.householdId)
    if (!derived) {
      if (visit.priceStatus === 'set') return visit.price
      return null
    }
    const id = isPortalServiceId(serviceId)
      ? serviceId
      : serviceId === 'pet_sitting'
        ? ('pet_sit' as PortalServiceId)
        : null
    if (!id) {
      if (visit.priceStatus === 'set') return visit.price
      return null
    }
    const line = derived.visitRates[id]
    if (line && isRateSet(line) && line.amount != null) {
      if (visit.priceStatus === 'set') return visit.price
      return line.amount
    }
    if (visit.priceStatus === 'set') return visit.price
    return null
  }
}

/** Build the tax-export rate card from applied directory + derived rates. */
export function buildIncomeFoundationRateCard(
  derived: DerivedClientRates[],
  directory: Household[],
): RateCardLookup {
  return new IncomeFoundationRateCard(derived, directory)
}
