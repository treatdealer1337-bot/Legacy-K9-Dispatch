/**
 * Map exact CSV client labels onto directory household ids.
 * Variants stay separate (Drogo ≠ Drogo/Mia) unless an explicit alias says otherwise.
 */

import type { Household } from '../../types'

/**
 * Explicit CSV client → household id for spelling / punctuation variants
 * of the *same* logged household. Do not use this to merge distinct clients.
 */
export const INCOME_CLIENT_HOUSEHOLD_ALIASES: Record<string, string> = {
  // Archive names use corrupted apostrophes in source; alias by id.
  "bo's pups": 'hh-bo-s-pups',
  "raquel's crew": 'hh-raquel-s-crew',
  // Same household, alternate pet spellings in the income log.
  'nico/evee/rohkee': 'hh-nico',
  // Maps placeholder household.
  macy: 'hh-maps-macy-allan',
}

/** Normalize for equality — keeps slash-joined variants distinct. */
export function normalizeClientLabel(value: string): string {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201a\u201b`]/g, "'")
    .replace(/\ufffd/g, "'") // corrupted apostrophes in some seed names
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*&\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface HouseholdMatch {
  householdId: string | null
  note?: string
}

/**
 * Resolve a CSV client string against the live directory.
 * Prefer exact normalized name; then aliases; never invent merges.
 */
export function matchIncomeClientToHousehold(
  client: string,
  directory: Pick<Household, 'id' | 'name'>[],
): HouseholdMatch {
  const key = normalizeClientLabel(client)
  const aliasId = INCOME_CLIENT_HOUSEHOLD_ALIASES[key]
  if (aliasId) {
    const hit = directory.find((h) => h.id === aliasId)
    if (hit) {
      return {
        householdId: hit.id,
        note: `alias → ${hit.name}`,
      }
    }
    return {
      householdId: aliasId,
      note: 'alias id (household not in directory yet)',
    }
  }

  const hits = directory.filter(
    (h) => normalizeClientLabel(h.name) === key,
  )
  if (hits.length === 1) {
    return { householdId: hits[0]!.id }
  }
  if (hits.length > 1) {
    return {
      householdId: hits[0]!.id,
      note: `ambiguous name; using ${hits[0]!.id}`,
    }
  }

  // Soft fallback: Wini ↔ Winnie spelling in directory seed.
  if (key.includes('wini')) {
    const winnieKey = key.replace(/wini/g, 'winnie')
    const soft = directory.filter(
      (h) => normalizeClientLabel(h.name) === winnieKey,
    )
    if (soft.length === 1) {
      return {
        householdId: soft[0]!.id,
        note: `wini→winnie → ${soft[0]!.name}`,
      }
    }
  }

  return {
    householdId: null,
    note: 'unmatched — rates keyed by client label until directory row exists',
  }
}

/** Stable synthetic id for unmatched income clients. */
export function incomeStubHouseholdId(client: string): string {
  const slug = normalizeClientLabel(client)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `hh-income-${slug || 'unknown'}`
}
