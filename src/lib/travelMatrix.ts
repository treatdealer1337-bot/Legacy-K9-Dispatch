export interface LatLng {
  lat: number
  lng: number
}

export type TravelProvider = 'google' | 'osrm' | 'haversine'

export interface TravelMatrix {
  /** Duration seconds; Infinity = unreachable / missing. */
  durations: number[][]
  /** Distance meters; Infinity = unreachable / missing. */
  distances: number[][]
  provider: TravelProvider
}

const OSRM_TABLE =
  'https://router.project-osrm.org/table/v1/driving'

/** In-memory cache keyed by rounded coords so Generate routes + snapshot share work. */
const cache = new Map<string, TravelMatrix>()

function roundCoord(n: number): number {
  return Math.round(n * 1e5) / 1e5
}

function cacheKey(points: LatLng[]): string {
  return points.map((p) => `${roundCoord(p.lat)},${roundCoord(p.lng)}`).join('|')
}

function emptyMatrix(n: number, provider: TravelProvider): TravelMatrix {
  const durations = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => Infinity),
  )
  const distances = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => Infinity),
  )
  for (let i = 0; i < n; i++) {
    durations[i]![i] = 0
    distances[i]![i] = 0
  }
  return { durations, distances, provider }
}

/** Crow-flies fallback with road fudge (~1.35×) when maps providers fail. */
function haversineMatrix(points: LatLng[]): TravelMatrix {
  const R = 3958.8
  const toRad = (d: number) => (d * Math.PI) / 180
  const n = points.length
  const matrix = emptyMatrix(n, 'haversine')
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      const a = points[i]!
      const b = points[j]!
      const dLat = toRad(b.lat - a.lat)
      const dLng = toRad(b.lng - a.lng)
      const lat1 = toRad(a.lat)
      const lat2 = toRad(b.lat)
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
      const miles = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
      const roadMiles = miles * 1.35
      matrix.distances[i]![j] = roadMiles * 1609.344
      // ~22 mph suburban average → seconds
      matrix.durations[i]![j] = (roadMiles / 22) * 3600
    }
  }
  return matrix
}

async function fetchOsrmMatrix(points: LatLng[]): Promise<TravelMatrix | null> {
  if (points.length === 0) return emptyMatrix(0, 'osrm')
  if (points.length === 1) return emptyMatrix(1, 'osrm')
  // OSRM wants lon,lat
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(';')
  const url = `${OSRM_TABLE}/${coords}?annotations=duration,distance`
  const res = await fetch(url)
  if (!res.ok) return null
  const data = (await res.json()) as {
    code?: string
    durations?: (number | null)[][]
    distances?: (number | null)[][]
  }
  if (data.code !== 'Ok' || !data.durations || !data.distances) return null
  const n = points.length
  const matrix = emptyMatrix(n, 'osrm')
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const d = data.durations[i]?.[j]
      const m = data.distances[i]?.[j]
      matrix.durations[i]![j] =
        d == null || !Number.isFinite(d) ? Infinity : d
      matrix.distances[i]![j] =
        m == null || !Number.isFinite(m) ? Infinity : m
    }
  }
  return matrix
}

async function fetchGoogleMatrix(
  points: LatLng[],
): Promise<TravelMatrix | null> {
  if (points.length === 0) return emptyMatrix(0, 'google')
  if (points.length === 1) return emptyMatrix(1, 'google')
  try {
    const res = await fetch('/api/travel-matrix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        points: points.map((p) => ({ lat: p.lat, lng: p.lng })),
      }),
    })
    if (res.status === 503 || res.status === 501) return null
    if (!res.ok) return null
    const data = (await res.json()) as {
      provider?: string
      durations?: number[][]
      distances?: number[][]
    }
    if (!data.durations || !data.distances) return null
    return {
      durations: data.durations,
      distances: data.distances,
      provider: 'google',
    }
  } catch {
    return null
  }
}

/**
 * NxN driving matrix for `points`.
 * Prefer Google (server key via /api/travel-matrix), then OSRM road network,
 * then haversine×1.35 fallback.
 */
export async function getTravelMatrix(
  points: LatLng[],
): Promise<TravelMatrix> {
  if (points.length === 0) return emptyMatrix(0, 'osrm')
  const key = cacheKey(points)
  const hit = cache.get(key)
  if (hit) return hit

  const google = await fetchGoogleMatrix(points)
  if (google) {
    cache.set(key, google)
    return google
  }

  const osrm = await fetchOsrmMatrix(points)
  if (osrm) {
    cache.set(key, osrm)
    return osrm
  }

  const fallback = haversineMatrix(points)
  cache.set(key, fallback)
  return fallback
}

export function clearTravelMatrixCache(): void {
  cache.clear()
}

export function metersToMiles(meters: number): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0
  return meters / 1609.344
}

export function secondsToMinutes(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0
  return Math.max(1, Math.round(seconds / 60))
}
