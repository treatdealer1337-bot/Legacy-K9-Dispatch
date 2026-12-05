import type { Household, Partner, TimeWindow, Visit } from '../types'
import { isDayStay } from '../utils'

export interface LatLng {
  lat: number
  lng: number
}

/** Shared duo home — start of day + return destination. */
export const HOME = {
  id: '__home__',
  name: 'Home',
  line1: '12314 Granada Way',
  city: 'Lake Ridge',
  state: 'Virginia',
  postalCode: '22192',
  /** Parcel approx (Lake Ridge / Woodbridge 22192). */
  lat: 38.686745,
  lng: -77.32973,
} as const

export const HOME_ADDRESS = `${HOME.line1}, ${HOME.city}, ${HOME.state} ${HOME.postalCode}`

export function homeCoords(): LatLng {
  return { lat: HOME.lat, lng: HOME.lng }
}

const WINDOW_ORDER: Record<TimeWindow, number> = {
  morning: 0,
  afternoon: 1,
  evening: 2,
  late: 3,
}

/** Approx road speeds (mph) by local hour — duo default, not live traffic. */
export function speedMphForLocalHour(hour: number): number {
  if (hour >= 7 && hour < 10) return 18
  if (hour >= 10 && hour < 15) return 25
  if (hour >= 15 && hour < 19) return 16
  if (hour >= 19 && hour < 22) return 22
  return 28
}

export function haversineMiles(a: LatLng, b: LatLng): number {
  const R = 3958.8
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function approxDriveMinutes(
  miles: number,
  at: Date = new Date(),
): number {
  if (miles <= 0 || !Number.isFinite(miles)) return 0
  const mph = speedMphForLocalHour(at.getHours())
  return Math.max(1, Math.round((miles / mph) * 60))
}

export function householdCoords(
  household: Household | undefined,
): LatLng | null {
  const lat = household?.address.lat
  const lng = household?.address.lng
  if (lat == null || lng == null) return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng }
}

export function formatHouseholdAddress(household: Household): string {
  const a = household.address
  const parts = [a.line1, a.line2, a.city, a.state, a.postalCode].filter(
    (p) => p && p.trim() && p !== 'TBD',
  )
  return parts.join(', ')
}

export function hasUsableAddress(household: Household | undefined): boolean {
  if (!household) return false
  if (householdCoords(household)) return true
  const line = household.address.line1?.trim()
  return Boolean(line && line !== 'TBD')
}

function mapsDirUrl(origin: string, destination: string): string {
  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    travelmode: 'driving',
  })
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

function householdDest(destination: Household): string | null {
  const coords = householdCoords(destination)
  if (coords) return `${coords.lat},${coords.lng}`
  const addr = formatHouseholdAddress(destination)
  return addr || null
}

/** Google Maps directions — phone GPS as origin → destination. */
export function googleMapsDirectionsUrl(destination: Household): string | null {
  const dest = householdDest(destination)
  if (!dest) return null
  return mapsDirUrl('Current Location', dest)
}

/** Home → stop (first-leg / from-home routing). */
export function googleMapsFromHomeUrl(destination: Household): string | null {
  const dest = householdDest(destination)
  if (!dest) return null
  return mapsDirUrl(HOME_ADDRESS, dest)
}

/** Current location → Home (return leg). */
export function googleMapsToHomeUrl(): string {
  return mapsDirUrl('Current Location', HOME_ADDRESS)
}

export function formatEtaLabel(miles: number, minutes: number): string {
  const mi = miles < 10 ? miles.toFixed(1) : String(Math.round(miles))
  return `~${mi} mi · ~${minutes} min`
}

export interface DriveLeg {
  fromVisitId: string
  toVisitId: string
  fromName: string
  toName: string
  miles: number | null
  minutes: number | null
  label: string
}

function legBetween(
  fromVisitId: string,
  toVisitId: string,
  fromName: string,
  toName: string,
  from: LatLng | null,
  to: LatLng | null,
  at: Date,
): DriveLeg {
  let miles: number | null = null
  let minutes: number | null = null
  let label = 'Address needed'
  if (from && to) {
    miles = haversineMiles(from, to)
    minutes = approxDriveMinutes(miles, at)
    label = formatEtaLabel(miles, minutes)
  }
  return {
    fromVisitId,
    toVisitId,
    fromName,
    toName,
    miles,
    minutes,
    label,
  }
}

/** Drive legs including Home → first stop and last stop → Home. */
export function buildDriveSnapshot(
  ordered: Visit[],
  directory: Household[],
  at: Date = new Date(),
): DriveLeg[] {
  if (ordered.length === 0) return []
  const byId = Object.fromEntries(directory.map((h) => [h.id, h]))
  const home = homeCoords()
  const legs: DriveLeg[] = []

  const first = ordered[0]!
  const firstHh = byId[first.householdId]
  legs.push(
    legBetween(
      HOME.id,
      first.id,
      HOME.name,
      firstHh?.name ?? first.householdId,
      home,
      householdCoords(firstHh),
      at,
    ),
  )

  for (let i = 0; i < ordered.length - 1; i++) {
    const from = ordered[i]!
    const to = ordered[i + 1]!
    const a = byId[from.householdId]
    const b = byId[to.householdId]
    legs.push(
      legBetween(
        from.id,
        to.id,
        a?.name ?? from.householdId,
        b?.name ?? to.householdId,
        householdCoords(a),
        householdCoords(b),
        at,
      ),
    )
  }

  const last = ordered[ordered.length - 1]!
  const lastHh = byId[last.householdId]
  legs.push(
    legBetween(
      last.id,
      HOME.id,
      lastHh?.name ?? last.householdId,
      HOME.name,
      householdCoords(lastHh),
      home,
      at,
    ),
  )
  return legs
}

/**
 * Duo defaults:
 * - Optimize **within** morning/afternoon/evening/late bands (not whole-day free shuffle).
 * - First band starts from **Home**; later bands continue from the previous stop.
 * - Visits with hardTime stay relative-stable (sorted by hardTime inside band).
 * - Amy-style day stays / overnight house sits are **pinned** (fixed index in band).
 * - Missing coords: keep relative window order (nearest-neighbor only among geocoded).
 */
export function optimizeHandlerRoute(
  visits: Visit[],
  directory: Household[],
  partner: Partner,
): Visit[] {
  const mine = visits.filter(
    (v) => v.status !== 'canceled' && v.claimedBy.includes(partner),
  )
  const byWindow = new Map<TimeWindow, Visit[]>()
  for (const v of mine) {
    const list = byWindow.get(v.timeWindow) ?? []
    list.push(v)
    byWindow.set(v.timeWindow, list)
  }

  const windows = (
    ['morning', 'afternoon', 'evening', 'late'] as TimeWindow[]
  ).filter((w) => byWindow.has(w))

  const byId = Object.fromEntries(directory.map((h) => [h.id, h]))
  const ordered: Visit[] = []
  let startFrom: LatLng | undefined = homeCoords()

  for (const w of windows) {
    const band = optimizeBand(byWindow.get(w) ?? [], directory, startFrom)
    ordered.push(...band)
    const last = band[band.length - 1]
    if (last) {
      const c = householdCoords(byId[last.householdId])
      startFrom = c ?? startFrom
    }
  }
  return ordered
}

function optimizeBand(
  band: Visit[],
  directory: Household[],
  startFrom?: LatLng,
): Visit[] {
  if (band.length <= 1) return band

  const pinned = band.filter((v) => isDayStay(v) || Boolean(v.hardTime?.trim()))
  const free = band.filter((v) => !isDayStay(v) && !v.hardTime?.trim())

  // Pin hardTime visits in chronological hardTime order; day stays keep input relative order
  const hardSorted = [...pinned].sort((a, b) => {
    if (isDayStay(a) !== isDayStay(b)) return isDayStay(a) ? 1 : -1
    return (a.hardTime ?? '').localeCompare(b.hardTime ?? '') || a.id.localeCompare(b.id)
  })

  if (free.length === 0) return hardSorted

  const byId = Object.fromEntries(directory.map((h) => [h.id, h]))
  const geocoded = free.filter((v) => householdCoords(byId[v.householdId]))
  const ungeocoded = free.filter((v) => !householdCoords(byId[v.householdId]))

  const hardOnly = hardSorted.filter((v) => !isDayStay(v))
  const stays = hardSorted.filter((v) => isDayStay(v))
  // Free walks: start from last hard stop if any, else Home / prior band stop
  let nnStart = startFrom
  if (hardOnly.length > 0) {
    const lastHard = hardOnly[hardOnly.length - 1]!
    nnStart = householdCoords(byId[lastHard.householdId]) ?? startFrom
  }
  const nn = nearestNeighbor(geocoded, byId, nnStart)
  ungeocoded.sort((a, b) => a.id.localeCompare(b.id))
  return [...hardOnly, ...nn, ...ungeocoded, ...stays]
}

function nearestNeighbor(
  visits: Visit[],
  byId: Record<string, Household>,
  startFrom?: LatLng,
): Visit[] {
  if (visits.length === 0) return visits
  if (visits.length === 1) return visits
  const remaining = [...visits]

  if (startFrom) {
    remaining.sort((a, b) => {
      const ca = householdCoords(byId[a.householdId])!
      const cb = householdCoords(byId[b.householdId])!
      const da = haversineMiles(startFrom, ca)
      const db = haversineMiles(startFrom, cb)
      return da - db || a.id.localeCompare(b.id)
    })
  } else {
    // Fallback: westernmost for stability
    remaining.sort((a, b) => {
      const ca = householdCoords(byId[a.householdId])!
      const cb = householdCoords(byId[b.householdId])!
      return ca.lng - cb.lng || a.id.localeCompare(b.id)
    })
  }

  const route: Visit[] = [remaining.shift()!]
  while (remaining.length) {
    const last = route[route.length - 1]!
    const lastC = householdCoords(byId[last.householdId])!
    let bestI = 0
    let bestD = Infinity
    for (let i = 0; i < remaining.length; i++) {
      const c = householdCoords(byId[remaining[i]!.householdId])!
      const d = haversineMiles(lastC, c)
      if (d < bestD) {
        bestD = d
        bestI = i
      }
    }
    route.push(remaining.splice(bestI, 1)[0]!)
  }
  return route
}

/** Apply 0-based routeOrder for partner onto visit copies. */
export function withRouteOrder(
  ordered: Visit[],
  partner: Partner,
): Visit[] {
  return ordered.map((v, i) => ({
    ...v,
    routeOrder: { ...v.routeOrder, [partner]: i },
  }))
}

export function sortByRouteOrder(
  visits: Visit[],
  partner: Partner,
): Visit[] {
  return [...visits].sort((a, b) => {
    const ao = a.routeOrder?.[partner]
    const bo = b.routeOrder?.[partner]
    if (ao != null && bo != null && ao !== bo) return ao - bo
    if (ao != null && bo == null) return -1
    if (ao == null && bo != null) return 1
    const w = WINDOW_ORDER[a.timeWindow] - WINDOW_ORDER[b.timeWindow]
    if (w !== 0) return w
    return a.id.localeCompare(b.id)
  })
}

export interface PetSearchHit {
  petName: string
  household: Household
  assignees: Partner[]
  visitSummaries: string[]
}

export function searchPetsOnDay(opts: {
  query: string
  directory: Household[]
  dayVisits: Visit[]
}): PetSearchHit[] {
  const raw = opts.query.trim().toLowerCase()
  if (!raw) return []
  const q = raw
    .replace(/^what'?s\s+/, '')
    .replace(/^where\s+is\s+/, '')
    .replace(/^address\s+for\s+/, '')
    .replace(/\s+address\??$/, '')
    .trim()
  if (!q) return []

  const hits: PetSearchHit[] = []
  for (const hh of opts.directory) {
    const pets = hh.pets.filter((p) => p.name.toLowerCase().includes(q))
    const householdMatch = hh.name.toLowerCase().includes(q)
    if (pets.length === 0 && !householdMatch) continue

    const todays = opts.dayVisits.filter(
      (v) => v.householdId === hh.id && v.status !== 'canceled',
    )
    const assignees = [
      ...new Set(todays.flatMap((v) => v.claimedBy)),
    ] as Partner[]
    const visitSummaries = todays.map((v) => {
      const who =
        v.claimedBy.length > 0 ? v.claimedBy.join(' + ') : 'not grabbed yet'
      return `${v.timeWindow}${v.hardTime ? ` ${v.hardTime}` : ''} · ${who}`
    })

    if (pets.length > 0) {
      for (const pet of pets) {
        hits.push({
          petName: pet.name,
          household: hh,
          assignees,
          visitSummaries,
        })
      }
    } else {
      hits.push({
        petName: hh.name,
        household: hh,
        assignees,
        visitSummaries,
      })
    }
  }
  return hits.slice(0, 8)
}
