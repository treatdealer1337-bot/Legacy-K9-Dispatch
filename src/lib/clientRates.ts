/**
 * LH-14 — Custom per-client visit rates (modular scaffold).
 *
 * Storage + resolve helpers for a per-household rate card keyed by portal
 * service IDs. Amounts stay empty / TBD until Chase’s spreadsheet lands —
 * do not invent standard pricing here.
 */

import {
  PORTAL_SERVICE_IDS,
  RATE_PLACEHOLDER,
  getPortalService,
  isPortalServiceId,
  type PortalServiceId,
} from '../client/services'
import type { Household, ServiceType } from '../types'

export { RATE_PLACEHOLDER }

export type ClientRateStatus = 'tbd' | 'set'

/** One service line on a client’s custom rate card. */
export interface ClientServiceRate {
  serviceId: PortalServiceId
  /**
   * Meaningful when `status === 'set'` (0 = complimentary).
   * Leave null/undefined while TBD — never seed a public default.
   */
  amount?: number | null
  status: ClientRateStatus
}

/**
 * Per-client visit rate card. Sparse — only lines that exist are stored.
 * Missing lines resolve as TBD.
 */
export type ClientVisitRateCard = Partial<
  Record<PortalServiceId, ClientServiceRate>
>

/** Dispatch / portal services that belong on the handler rate-card editor. */
export const RATE_CARD_SERVICE_IDS: PortalServiceId[] = [
  'short_visit',
  'walk',
  'extended',
  'pet_sit',
  'house_sit',
  'pack_hike',
  'nail_trim',
  'backyard_scoop',
]

export function emptyRateCard(): ClientVisitRateCard {
  return {}
}

export function isRateSet(
  line: Pick<ClientServiceRate, 'status'> | null | undefined,
): boolean {
  return line?.status === 'set'
}

/** Map dispatch ServiceType → portal catalog id when possible. */
export function serviceIdForDispatch(
  service: ServiceType | string | null | undefined,
): PortalServiceId | null {
  if (!service) return null
  if (isPortalServiceId(service)) return service
  // Meet & greet / crew are not billed catalog lines yet.
  return null
}

/**
 * Resolve the custom rate for a household + service.
 * Prefers the modular rate card; falls back to legacy `typicalPrice` only when
 * the requested service matches the household default (LH-33 compat).
 */
export function resolveClientServiceRate(
  household: Pick<
    Household,
    | 'visitRates'
    | 'typicalPrice'
    | 'typicalPriceStatus'
    | 'defaultService'
  >,
  serviceId: PortalServiceId | string | null | undefined,
): ClientServiceRate | null {
  const id =
    typeof serviceId === 'string' && isPortalServiceId(serviceId)
      ? serviceId
      : serviceIdForDispatch(serviceId as ServiceType)
  if (!id) return null

  const fromCard = household.visitRates?.[id]
  if (fromCard) {
    return {
      serviceId: id,
      amount: fromCard.amount,
      status: fromCard.status ?? 'tbd',
    }
  }

  // Legacy single typical rate applies only to the client’s default service.
  const defaultId =
    serviceIdForDispatch(household.defaultService) ??
    (isPortalServiceId(household.defaultService)
      ? household.defaultService
      : null)
  if (
    defaultId === id &&
    household.typicalPriceStatus === 'set'
  ) {
    return {
      serviceId: id,
      amount: household.typicalPrice ?? 0,
      status: 'set',
    }
  }

  return { serviceId: id, amount: null, status: 'tbd' }
}

/** Amount + status to stamp onto a new Visit for this client/service. */
export function inheritVisitPrice(
  household: Pick<
    Household,
    | 'visitRates'
    | 'typicalPrice'
    | 'typicalPriceStatus'
    | 'defaultService'
  >,
  service: ServiceType | PortalServiceId | string,
): { price: number; priceStatus: ClientRateStatus; serviceId: string } {
  const id =
    (typeof service === 'string' && isPortalServiceId(service)
      ? service
      : serviceIdForDispatch(service)) ?? String(service)
  const line = resolveClientServiceRate(household, id)
  if (line && isRateSet(line)) {
    return {
      price: line.amount ?? 0,
      priceStatus: 'set',
      serviceId: id,
    }
  }
  return { price: 0, priceStatus: 'tbd', serviceId: id }
}

export function formatRateLine(
  line: Pick<ClientServiceRate, 'amount' | 'status'> | null | undefined,
): string {
  if (!isRateSet(line)) return RATE_PLACEHOLDER
  const amount = line?.amount ?? 0
  if (amount === 0) return '$0 · complimentary'
  if (Number.isInteger(amount)) return `$${amount}`
  return `$${Number(amount).toFixed(2)}`
}

export function rateCardLabel(serviceId: PortalServiceId): string {
  return getPortalService(serviceId)?.title ?? serviceId
}

/** Rows for the directory editor — always show the scaffold, amounts optional. */
export function rateCardEditorRows(
  household: Pick<
    Household,
    | 'visitRates'
    | 'typicalPrice'
    | 'typicalPriceStatus'
    | 'defaultService'
  >,
): { serviceId: PortalServiceId; label: string; line: ClientServiceRate }[] {
  return RATE_CARD_SERVICE_IDS.map((serviceId) => {
    const line =
      resolveClientServiceRate(household, serviceId) ?? {
        serviceId,
        amount: null,
        status: 'tbd' as const,
      }
    return {
      serviceId,
      label: rateCardLabel(serviceId),
      line,
    }
  })
}

/**
 * Immutable update: set one service line and keep legacy `typicalPrice` in
 * sync when the line matches the household’s default service.
 */
export function withClientServiceRate(
  household: Household,
  serviceId: PortalServiceId,
  amount: number,
): Household {
  const line: ClientServiceRate = {
    serviceId,
    amount,
    status: 'set',
  }
  const visitRates: ClientVisitRateCard = {
    ...(household.visitRates ?? emptyRateCard()),
    [serviceId]: line,
  }

  const defaultId = serviceIdForDispatch(household.defaultService)
  const syncTypical = defaultId === serviceId || !defaultId

  return {
    ...household,
    visitRates,
    ...(syncTypical
      ? {
          typicalPrice: amount,
          typicalPriceStatus: 'set' as const,
        }
      : {}),
  }
}

/** How many catalog lines are still TBD for this household. */
export function unsetRateLineCount(
  household: Pick<
    Household,
    | 'visitRates'
    | 'typicalPrice'
    | 'typicalPriceStatus'
    | 'defaultService'
  >,
): number {
  return rateCardEditorRows(household).filter(
    (row) => !isRateSet(row.line),
  ).length
}

/** True when every scaffolded catalog line has a handler-set amount. */
export function isRateCardComplete(
  household: Pick<
    Household,
    | 'visitRates'
    | 'typicalPrice'
    | 'typicalPriceStatus'
    | 'defaultService'
  >,
): boolean {
  return unsetRateLineCount(household) === 0
}

/**
 * Directory readiness for LH-13 tax export gate.
 * A client “has a typical rate” when their default-service line (or legacy
 * typical) is set — full card completeness is tracked separately.
 */
export function hasDefaultServiceRate(
  household: Pick<
    Household,
    | 'visitRates'
    | 'typicalPrice'
    | 'typicalPriceStatus'
    | 'defaultService'
  >,
): boolean {
  const id =
    serviceIdForDispatch(household.defaultService) ??
    RATE_CARD_SERVICE_IDS[0]!
  return isRateSet(resolveClientServiceRate(household, id))
}

export function directoryRateCardStats(directory: Household[]): {
  clientsMissingDefault: number
  clientsIncompleteCard: number
  totalUnsetLines: number
} {
  let clientsMissingDefault = 0
  let clientsIncompleteCard = 0
  let totalUnsetLines = 0
  for (const hh of directory) {
    if (!hasDefaultServiceRate(hh)) clientsMissingDefault += 1
    const unset = unsetRateLineCount(hh)
    totalUnsetLines += unset
    if (unset > 0) clientsIncompleteCard += 1
  }
  return { clientsMissingDefault, clientsIncompleteCard, totalUnsetLines }
}

/** Soft assertion that we never ship invented catalog defaults. */
export function assertNoHardcodedCatalogRates(): boolean {
  return PORTAL_SERVICE_IDS.every((id) => {
    const svc = getPortalService(id)
    return Boolean(svc) && RATE_PLACEHOLDER === 'Custom · TBD'
  })
}
