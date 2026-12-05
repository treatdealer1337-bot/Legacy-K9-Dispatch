/**
 * Client-facing pricing helpers.
 *
 * Visit rates are custom per client — do not expose invented standard dollars.
 * Handlers set / override amounts later (LH-33 earnings, LH-14 rates).
 */

import {
  RATE_PLACEHOLDER,
  type PortalServiceId,
} from './services'

export { RATE_PLACEHOLDER }

/** Display label when no per-client rate is known yet. */
export function rateLabel(_serviceId?: PortalServiceId): string {
  return RATE_PLACEHOLDER
}

/** Short note under the rate column. */
export const RATE_NOTE =
  'Your rate is set with Legacy K9 — handlers confirm or adjust before visits count toward earnings.'
