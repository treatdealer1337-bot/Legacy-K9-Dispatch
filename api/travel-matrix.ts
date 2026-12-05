/**
 * Server proxy for Google Distance Matrix.
 * Uses GOOGLE_MAPS_API_KEY (never expose in VITE_*).
 * Returns 503 when the key is unset so the client can fall back to OSRM.
 */

type Point = { lat: number; lng: number }

function isPoint(v: unknown): v is Point {
  if (!v || typeof v !== 'object') return false
  const p = v as Point
  return Number.isFinite(p.lat) && Number.isFinite(p.lng)
}

export default async function handler(
  req: {
    method?: string
    body?: unknown
  },
  res: {
    status: (code: number) => {
      json: (body: unknown) => void
      end: () => void
    }
    setHeader: (k: string, v: string) => void
  },
) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.status(204).end()
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' })
    return
  }

  const key = process.env.GOOGLE_MAPS_API_KEY?.trim()
  if (!key) {
    res.status(503).json({
      error: 'GOOGLE_MAPS_API_KEY not configured',
      provider: null,
    })
    return
  }

  const body =
    typeof req.body === 'string'
      ? (JSON.parse(req.body) as { points?: unknown })
      : ((req.body ?? {}) as { points?: unknown })
  const raw = Array.isArray(body.points) ? body.points : []
  const points = raw.filter(isPoint)
  if (points.length === 0) {
    res.status(400).json({ error: 'points required' })
    return
  }
  if (points.length > 25) {
    res.status(400).json({ error: 'max 25 points per request' })
    return
  }

  const n = points.length
  const durations: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => Infinity),
  )
  const distances: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => Infinity),
  )
  for (let i = 0; i < n; i++) {
    durations[i]![i] = 0
    distances[i]![i] = 0
  }

  // Distance Matrix allows up to 25 origins × 25 destinations; one call covers us.
  const locs = points.map((p) => `${p.lat},${p.lng}`).join('|')
  const url = new URL(
    'https://maps.googleapis.com/maps/api/distancematrix/json',
  )
  url.searchParams.set('origins', locs)
  url.searchParams.set('destinations', locs)
  url.searchParams.set('mode', 'driving')
  url.searchParams.set('units', 'metric')
  url.searchParams.set('key', key)

  const gRes = await fetch(url.toString())
  if (!gRes.ok) {
    res.status(502).json({ error: 'Google Distance Matrix HTTP error' })
    return
  }
  const data = (await gRes.json()) as {
    status?: string
    error_message?: string
    rows?: {
      elements?: {
        status?: string
        duration?: { value?: number }
        distance?: { value?: number }
      }[]
    }[]
  }

  if (data.status !== 'OK') {
    res.status(502).json({
      error: data.error_message ?? data.status ?? 'Distance Matrix failed',
    })
    return
  }

  for (let i = 0; i < n; i++) {
    const row = data.rows?.[i]?.elements ?? []
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      const el = row[j]
      if (el?.status === 'OK' && el.duration?.value != null) {
        durations[i]![j] = el.duration.value
        distances[i]![j] = el.distance?.value ?? Infinity
      }
    }
  }

  res.status(200).json({
    provider: 'google',
    durations,
    distances,
  })
}
