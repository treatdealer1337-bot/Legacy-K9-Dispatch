import type { Household, Partner, TimeWindow, Visit } from '../types'
import { isDayStay } from '../utils'
import {
  getTravelMatrix,
  metersToMiles,
  secondsToMinutes,
  type LatLng,
  type TravelProvider,
} from './travelMatrix'

export type { LatLng, TravelProvider }

/** Shared duo home — start of day + return destination (also PR #14). */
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

/** Representative local hour for ETA labeling by band (America/New_York day). */
export function hourForTimeWindow(window: TimeWindow): number {
  switch (window) {
    case 'morning':
      return 9
    case 'afternoon':
      return 14
    case 'evening':
      return 18
    case 'late':
      return 20
  }
}

/**
 * Coords usable for road routing. Ignores placeholder NYC pins on TBD
 * addresses — those distorted NN into nonsense “across town” legs.
 */
export function householdCoords(
  household: Household | undefined,
): LatLng | null {
  if (!household) return null
  const line = household.address.line1?.trim()
  if (!line || line === 'TBD') return null
  const lat = household.address.lat
  const lng = household.address.lng
  if (lat == null || lng == null) return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  // Drop obvious out-of-area placeholders (Legacy Heights seed used NYC).
  if (lat > 39.5 || lat < 37.5 || lng > -76.5 || lng < -78.5) return null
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
  /** True when consecutive visits are the same household (no drive). */
  sameStop?: boolean
}

function sameHouseholdLeg(
  fromVisitId: string,
  toVisitId: string,
  fromName: string,
  toName: string,
): DriveLeg {
  return {
    fromVisitId,
    toVisitId,
    fromName,
    toName,
    miles: 0,
    minutes: 0,
    label: 'Same stop · next window',
    sameStop: true,
  }
}

/**
 * Drive legs including Home → first and last → Home.
 * Uses a real road matrix (Google when keyed, else OSRM).
 * Skips fake drives when the same household repeats across windows
 * (the “Mali → Mali” / Molly → Molly bug).
 */
export async function buildDriveSnapshot(
  ordered: Visit[],
  directory: Household[],
): Promise<{ legs: DriveLeg[]; provider: TravelProvider }> {
  if (ordered.length === 0) return { legs: [], provider: 'osrm' }

  const byId = Object.fromEntries(directory.map((h) => [h.id, h]))
  const home = homeCoords()

  type Node = {
    visitId: string
    householdId: string | null
    name: string
    coords: LatLng | null
  }

  const nodes: Node[] = [
    {
      visitId: HOME.id,
      householdId: null,
      name: HOME.name,
      coords: home,
    },
  ]
  for (const v of ordered) {
    const hh = byId[v.householdId]
    nodes.push({
      visitId: v.id,
      householdId: v.householdId,
      name: hh?.name ?? v.householdId,
      coords: householdCoords(hh),
    })
  }
  nodes.push({
    visitId: HOME.id,
    householdId: null,
    name: HOME.name,
    coords: home,
  })

  const pointIndex: number[] = []
  const uniquePoints: LatLng[] = []
  for (const n of nodes) {
    if (!n.coords) {
      pointIndex.push(-1)
      continue
    }
    let idx = uniquePoints.findIndex(
      (p) =>
        Math.abs(p.lat - n.coords!.lat) < 1e-5 &&
        Math.abs(p.lng - n.coords!.lng) < 1e-5,
    )
    if (idx < 0) {
      idx = uniquePoints.length
      uniquePoints.push(n.coords)
    }
    pointIndex.push(idx)
  }

  const matrix =
    uniquePoints.length > 0
      ? await getTravelMatrix(uniquePoints)
      : {
          durations: [] as number[][],
          distances: [] as number[][],
          provider: 'osrm' as TravelProvider,
        }

  const legs: DriveLeg[] = []
  for (let i = 0; i < nodes.length - 1; i++) {
    const from = nodes[i]!
    const to = nodes[i + 1]!

    // Same household back-to-back (e.g. Molly morning → Molly afternoon)
    if (
      from.householdId &&
      to.householdId &&
      from.householdId === to.householdId
    ) {
      legs.push(
        sameHouseholdLeg(from.visitId, to.visitId, from.name, to.name),
      )
      continue
    }

    const fi = pointIndex[i]!
    const ti = pointIndex[i + 1]!
    let miles: number | null = null
    let minutes: number | null = null
    let label = 'Address needed'
    if (fi >= 0 && ti >= 0) {
      const meters = matrix.distances[fi]?.[ti]
      const seconds = matrix.durations[fi]?.[ti]
      if (
        meters != null &&
        seconds != null &&
        Number.isFinite(meters) &&
        Number.isFinite(seconds)
      ) {
        // Sub-80m: treat as same pin (rounding / duplicate geocode)
        if (meters < 80) {
          legs.push(
            sameHouseholdLeg(from.visitId, to.visitId, from.name, to.name),
          )
          continue
        }
        miles = metersToMiles(meters)
        minutes = secondsToMinutes(seconds)
        label = formatEtaLabel(miles, minutes)
      }
    }
    legs.push({
      fromVisitId: from.visitId,
      toVisitId: to.visitId,
      fromName: from.name,
      toName: to.name,
      miles,
      minutes,
      label,
    })
  }

  return { legs, provider: matrix.provider }
}

export interface OptimizeResult {
  ordered: Visit[]
  provider: TravelProvider
}

/**
 * Duo defaults + road matrix:
 * - Optimize **within** morning/afternoon/evening/late bands.
 * - First band starts from **Home**; later bands continue from prior stop.
 * - hardTime / day stays pinned.
 * - Durations from Google Distance Matrix (when keyed) or OSRM roads.
 */
export async function optimizeHandlerRoute(
  visits: Visit[],
  directory: Household[],
  partner: Partner,
): Promise<OptimizeResult> {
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

  // Collect all points we need for a shared matrix (Home + every geocoded stop)
  const points: LatLng[] = [homeCoords()]
  const visitPointIndex = new Map<string, number>()
  for (const v of mine) {
    const c = householdCoords(byId[v.householdId])
    if (!c) continue
    let idx = points.findIndex(
      (p) => Math.abs(p.lat - c.lat) < 1e-5 && Math.abs(p.lng - c.lng) < 1e-5,
    )
    if (idx < 0) {
      idx = points.length
      points.push(c)
    }
    visitPointIndex.set(v.id, idx)
  }

  const matrix = await getTravelMatrix(points)
  const homeIdx = 0

  const ordered: Visit[] = []
  let startIdx = homeIdx

  for (const w of windows) {
    const band = optimizeBand(
      byWindow.get(w) ?? [],
      visitPointIndex,
      matrix.durations,
      startIdx,
    )
    ordered.push(...band)
    const last = band[band.length - 1]
    if (last) {
      const idx = visitPointIndex.get(last.id)
      if (idx != null) startIdx = idx
    }
  }

  return { ordered, provider: matrix.provider }
}

function optimizeBand(
  band: Visit[],
  visitPointIndex: Map<string, number>,
  durations: number[][],
  startIdx: number,
): Visit[] {
  if (band.length <= 1) return band

  const pinned = band.filter((v) => isDayStay(v) || Boolean(v.hardTime?.trim()))
  const free = band.filter((v) => !isDayStay(v) && !v.hardTime?.trim())

  const hardSorted = [...pinned].sort((a, b) => {
    if (isDayStay(a) !== isDayStay(b)) return isDayStay(a) ? 1 : -1
    return (
      (a.hardTime ?? '').localeCompare(b.hardTime ?? '') ||
      a.id.localeCompare(b.id)
    )
  })

  if (free.length === 0) return hardSorted

  const geocoded = free.filter((v) => visitPointIndex.has(v.id))
  const ungeocoded = free.filter((v) => !visitPointIndex.has(v.id))

  const hardOnly = hardSorted.filter((v) => !isDayStay(v))
  const stays = hardSorted.filter((v) => isDayStay(v))

  let nnStart = startIdx
  if (hardOnly.length > 0) {
    const lastHard = hardOnly[hardOnly.length - 1]!
    nnStart = visitPointIndex.get(lastHard.id) ?? startIdx
  }

  const nn = nearestNeighborMatrix(geocoded, visitPointIndex, durations, nnStart)
  ungeocoded.sort((a, b) => a.id.localeCompare(b.id))
  return [...hardOnly, ...nn, ...ungeocoded, ...stays]
}

function nearestNeighborMatrix(
  visits: Visit[],
  visitPointIndex: Map<string, number>,
  durations: number[][],
  startIdx: number,
): Visit[] {
  if (visits.length <= 1) return visits
  const remaining = [...visits]

  remaining.sort((a, b) => {
    const ia = visitPointIndex.get(a.id)!
    const ib = visitPointIndex.get(b.id)!
    const da = durations[startIdx]?.[ia] ?? Infinity
    const db = durations[startIdx]?.[ib] ?? Infinity
    return da - db || a.id.localeCompare(b.id)
  })

  const route: Visit[] = [remaining.shift()!]
  while (remaining.length) {
    const last = route[route.length - 1]!
    const lastI = visitPointIndex.get(last.id)!
    let bestI = 0
    let bestD = Infinity
    for (let i = 0; i < remaining.length; i++) {
      const idx = visitPointIndex.get(remaining[i]!.id)!
      const d = durations[lastI]?.[idx] ?? Infinity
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
    const pets = hh.pets.filter((p) => {
      const name = p.name.toLowerCase()
      const nick = p.nickname?.toLowerCase() ?? ''
      return name.includes(q) || nick.includes(q)
    })
    const householdMatch =
      hh.name.toLowerCase().includes(q) ||
      hh.ownerName.toLowerCase().includes(q) ||
      hh.contactName.toLowerCase().includes(q)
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
          petName: pet.nickname
            ? `${pet.name} (${pet.nickname})`
            : pet.name,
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

/** @deprecated Kept for any leftover callers; prefer road matrix ETAs. */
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

/** @deprecated Prefer matrix-based minutes. */
export function speedMphForLocalHour(hour: number): number {
  if (hour >= 7 && hour < 10) return 18
  if (hour >= 10 && hour < 15) return 25
  if (hour >= 15 && hour < 19) return 16
  if (hour >= 19 && hour < 22) return 22
  return 28
}

/** @deprecated Prefer matrix-based minutes. */
export function approxDriveMinutes(
  miles: number,
  at: Date = new Date(),
): number {
  if (miles <= 0 || !Number.isFinite(miles)) return 0
  const mph = speedMphForLocalHour(at.getHours())
  return Math.max(1, Math.round((miles / mph) * 60))
}
