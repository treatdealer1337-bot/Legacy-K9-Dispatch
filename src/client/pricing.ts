/** Client-facing rates. */

export const WALK_BASE = 25
export const WALK_HOUR = 45
export const PACK_HIKE = 75
export const EXTRA_ANIMAL = 10
export const HOUSE_SIT_NIGHT = 85
export const HOLIDAY_DAY = 30
export const HOLIDAY_VISIT = 20
export const NAIL_TRIM = 20

/** Flat rate per backyard scooping visit. */
export const BACKYARD_SCOOP_PRICE = 20

export function formatMoney(amount: number): string {
  return `$${amount}`
}
