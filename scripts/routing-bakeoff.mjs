#!/usr/bin/env node
/**
 * Week-47 routing bakeoff: compare stop-order approaches on last week's
 * geocoded schedule using a shared OSRM road matrix.
 *
 * Run: node scripts/routing-bakeoff.mjs
 * Optional: --json  (machine-readable summary only)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const fixturePath = join(__dirname, 'fixtures/week47-routing.json')
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))

const WINDOWS = ['morning', 'afternoon', 'evening', 'late']
const LATE_PENALTY = 45 // minutes equivalent per late arrival in composite score
const OSRM_TABLE = 'https://router.project-osrm.org/table/v1/driving'

function isDayStay(v) {
  return (
    v.serviceType === 'house_sit' ||
    (v.serviceType === 'pet_sit' && (v.durationMin ?? 0) >= 240)
  )
}

function parseHardTimeMinutes(hardTime) {
  if (!hardTime?.trim()) return null
  const raw = hardTime.trim()
  const range = raw.match(
    /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*[–\-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i,
  )
  if (range) {
    const startH = Number(range[1])
    const startM = Number(range[2] ?? 0)
    let startAp = range[3]?.toUpperCase()
    if (!startAp && startH === 12) startAp = 'PM'
    if (!startAp) startAp = startH < 7 ? 'PM' : 'AM'
    return toMinutes(startH, startM, startAp)
  }
  const single = raw.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i)
  if (!single) return null
  return toMinutes(Number(single[1]), Number(single[2] ?? 0), single[3].toUpperCase())
}

function toMinutes(hour, minute, ap) {
  let h = hour % 12
  if (ap === 'PM') h += 12
  return h * 60 + minute
}

function haversineMiles(a, b) {
  const R = 3958.8
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

function permutations(arr) {
  if (arr.length <= 1) return [arr]
  const out = []
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)]
    for (const p of permutations(rest)) out.push([arr[i], ...p])
  }
  return out
}

async function fetchOsrmMatrix(points) {
  if (points.length <= 1) {
    return {
      durations: [[0]],
      distances: [[0]],
      provider: 'osrm',
    }
  }
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(';')
  const url = `${OSRM_TABLE}/${coords}?annotations=duration,distance`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`)
  const data = await res.json()
  if (data.code !== 'Ok') throw new Error(`OSRM ${data.code}`)
  return {
    durations: data.durations,
    distances: data.distances,
    provider: 'osrm',
  }
}

function buildPoints(households) {
  const home = fixture.home
  const points = [{ id: home.id, name: home.name, lat: home.lat, lng: home.lng }]
  const indexByHousehold = new Map()
  for (const h of households) {
    indexByHousehold.set(h.id, points.length)
    points.push({ id: h.id, name: h.name, lat: h.lat, lng: h.lng })
  }
  return { points, indexByHousehold, homeIdx: 0 }
}

function driveSeconds(durations, fromIdx, toIdx) {
  const s = durations[fromIdx]?.[toIdx]
  if (s == null || !Number.isFinite(s)) return Infinity
  return s
}

function nearestNeighbor(free, visitIdx, durations, startIdx) {
  if (free.length <= 1) return [...free]
  const remaining = [...free]
  remaining.sort((a, b) => {
    const da = driveSeconds(durations, startIdx, visitIdx.get(a.id))
    const db = driveSeconds(durations, startIdx, visitIdx.get(b.id))
    return da - db || a.id.localeCompare(b.id)
  })
  const route = [remaining.shift()]
  while (remaining.length) {
    const lastI = visitIdx.get(route[route.length - 1].id)
    let bestI = 0
    let bestD = Infinity
    for (let i = 0; i < remaining.length; i++) {
      const d = driveSeconds(durations, lastI, visitIdx.get(remaining[i].id))
      if (d < bestD) {
        bestD = d
        bestI = i
      }
    }
    route.push(remaining.splice(bestI, 1)[0])
  }
  return route
}

function legacyHaversineNn(free, byHh, startPoint) {
  if (free.length <= 1) return [...free]
  const remaining = [...free]
  // Old behavior: westernmost first among free (ignore startPoint except for NN after)
  remaining.sort((a, b) => {
    const ca = byHh.get(a.householdId)
    const cb = byHh.get(b.householdId)
    return ca.lng - cb.lng || a.id.localeCompare(b.id)
  })
  const route = [remaining.shift()]
  while (remaining.length) {
    const last = byHh.get(route[route.length - 1].householdId)
    let bestI = 0
    let bestD = Infinity
    for (let i = 0; i < remaining.length; i++) {
      const c = byHh.get(remaining[i].householdId)
      const d = haversineMiles(last, c)
      if (d < bestD) {
        bestD = d
        bestI = i
      }
    }
    route.push(remaining.splice(bestI, 1)[0])
  }
  // If startPoint provided, optionally re-run from nearest to start — legacy used westernmost
  void startPoint
  return route
}

function twoOpt(free, visitIdx, durations, startIdx) {
  if (free.length <= 2) return nearestNeighbor(free, visitIdx, durations, startIdx)
  let route = nearestNeighbor(free, visitIdx, durations, startIdx)
  const pathCost = (r) => {
    let cost = 0
    let cur = startIdx
    for (const v of r) {
      const i = visitIdx.get(v.id)
      cost += driveSeconds(durations, cur, i)
      cur = i
    }
    return cost
  }
  let improved = true
  while (improved) {
    improved = false
    for (let i = 0; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const next = [
          ...route.slice(0, i),
          ...route.slice(i, k + 1).reverse(),
          ...route.slice(k + 1),
        ]
        if (pathCost(next) + 1e-6 < pathCost(route)) {
          route = next
          improved = true
        }
      }
    }
  }
  return route
}

function exactMinDrive(free, visitIdx, durations, startIdx) {
  if (free.length <= 1) return [...free]
  if (free.length > 7) return twoOpt(free, visitIdx, durations, startIdx)
  let best = null
  let bestCost = Infinity
  for (const perm of permutations(free)) {
    let cost = 0
    let cur = startIdx
    for (const v of perm) {
      cost += driveSeconds(durations, cur, visitIdx.get(v.id))
      cur = visitIdx.get(v.id)
    }
    if (cost < bestCost) {
      bestCost = cost
      best = perm
    }
  }
  return best
}

function simulateBandPartial(
  sequence,
  visitIdx,
  durations,
  startIdx,
  clockMin,
  windowStart,
  windowEnd,
) {
  let cur = startIdx
  let clock = clockMin
  let driveSec = 0
  let idleMin = 0
  let late = 0
  let onTime = 0
  for (const v of sequence) {
    const idx = visitIdx.get(v.id)
    const same =
      sequence.length > 0 &&
      cur !== startIdx &&
      // same household as previous visit in full route handled outside
      false
    void same
    const sec = driveSeconds(durations, cur, idx)
    const driveMin = Math.max(0, Math.round(sec / 60))
    driveSec += Number.isFinite(sec) ? sec : 0
    clock += driveMin
    const arrive = clock
    const hard = parseHardTimeMinutes(v.hardTime)
    const earliest = hard ?? windowStart
    const serviceStart = Math.max(arrive, earliest)
    idleMin += Math.max(0, serviceStart - arrive)
    // Arrival accuracy: early+wait OK; late past window end (or hard) is miss
    const deadline = hard ?? windowEnd
    if (arrive <= deadline) onTime += 1
    else late += 1
    clock = serviceStart + Math.max(1, v.durationMin || 30)
    cur = idx
  }
  return { driveSec, idleMin, late, onTime, clock, endIdx: cur }
}

function exactTimeAware(
  free,
  visitIdx,
  durations,
  startIdx,
  clockMin,
  windowStart,
  windowEnd,
) {
  if (free.length <= 1) return [...free]
  if (free.length > 7) return twoOpt(free, visitIdx, durations, startIdx)
  let best = null
  let bestScore = Infinity
  for (const perm of permutations(free)) {
    const sim = simulateBandPartial(
      perm,
      visitIdx,
      durations,
      startIdx,
      clockMin,
      windowStart,
      windowEnd,
    )
    const score =
      sim.driveSec / 60 + sim.idleMin + LATE_PENALTY * sim.late
    if (score < bestScore) {
      bestScore = score
      best = perm
    }
  }
  return best
}

function optimizeDay(dayVisits, ctx, approach) {
  const { visitIdx, durations, homeIdx, byHh, windowStartMin, windowEndMin } =
    ctx
  const byWindow = new Map()
  for (const v of dayVisits) {
    const list = byWindow.get(v.timeWindow) ?? []
    list.push(v)
    byWindow.set(v.timeWindow, list)
  }
  const windows = WINDOWS.filter((w) => byWindow.has(w))
  const ordered = []
  let startIdx = homeIdx

  for (const w of windows) {
    const band = byWindow.get(w)
    const pinned = band.filter((v) => isDayStay(v) || Boolean(v.hardTime?.trim()))
    const free = band.filter((v) => !isDayStay(v) && !v.hardTime?.trim())
    const hardSorted = [...pinned].sort((a, b) => {
      if (isDayStay(a) !== isDayStay(b)) return isDayStay(a) ? 1 : -1
      return (
        (a.hardTime ?? '').localeCompare(b.hardTime ?? '') ||
        a.id.localeCompare(b.id)
      )
    })
    const hardOnly = hardSorted.filter((v) => !isDayStay(v))
    const stays = hardSorted.filter((v) => isDayStay(v))

    // Clock / position after prior windows (for time-aware + NN start)
    const prior = simulateRoute(
      ordered,
      visitIdx,
      durations,
      homeIdx,
      windowStartMin,
      windowEndMin,
      byHh,
    )
    let nnStart = ordered.length ? prior.endIdx : startIdx
    let clock = ordered.length ? prior.clockEnd : fixture.dayStartMin

    // Hard/pinned stops first within the band
    const prefix = []
    for (const v of hardOnly) {
      prefix.push(v)
      const idx = visitIdx.get(v.id)
      if (idx == null) continue
      const sec = driveSeconds(durations, nnStart, idx)
      clock += Number.isFinite(sec) ? Math.max(0, Math.round(sec / 60)) : 0
      const hard = parseHardTimeMinutes(v.hardTime)
      const earliest = hard ?? windowStartMin[w]
      const serviceStart = Math.max(clock, earliest)
      clock = serviceStart + Math.max(1, v.durationMin || 30)
      nnStart = idx
    }

    let freeOrdered
    if (approach === 'seed-order') {
      freeOrdered = [...free]
    } else if (approach === 'legacy-haversine-nn') {
      freeOrdered = legacyHaversineNn(free, byHh, null)
    } else if (approach === 'current-matrix-nn') {
      freeOrdered = nearestNeighbor(free, visitIdx, durations, nnStart)
    } else if (approach === 'matrix-nn-2opt') {
      freeOrdered = twoOpt(free, visitIdx, durations, nnStart)
    } else if (approach === 'matrix-exact-drive') {
      freeOrdered = exactMinDrive(free, visitIdx, durations, nnStart)
    } else if (approach === 'matrix-exact-score') {
      freeOrdered = exactTimeAware(
        free,
        visitIdx,
        durations,
        nnStart,
        clock,
        windowStartMin[w],
        windowEndMin[w],
      )
    } else {
      throw new Error(`Unknown approach ${approach}`)
    }

    ordered.push(...prefix, ...freeOrdered, ...stays)
    startIdx = nnStart
  }

  return ordered
}

function simulateRoute(
  ordered,
  visitIdx,
  durations,
  homeIdx,
  windowStartMin,
  windowEndMin,
  byHh,
) {
  let cur = homeIdx
  let clock = fixture.dayStartMin
  let driveSec = 0
  let idleMin = 0
  let late = 0
  let onTime = 0
  let prevHousehold = null

  for (const v of ordered) {
    const idx = visitIdx.get(v.id)
    if (idx == null) continue

    if (prevHousehold && prevHousehold === v.householdId) {
      // Same stop · next window — no drive
      const hard = parseHardTimeMinutes(v.hardTime)
      const earliest = hard ?? windowStartMin[v.timeWindow]
      const arrive = clock
      const serviceStart = Math.max(arrive, earliest)
      idleMin += Math.max(0, serviceStart - arrive)
      const deadline = hard ?? windowEndMin[v.timeWindow]
      if (arrive <= deadline || serviceStart <= deadline) onTime += 1
      else late += 1
      clock = serviceStart + Math.max(1, v.durationMin || 30)
      prevHousehold = v.householdId
      continue
    }

    const sec = driveSeconds(durations, cur, idx)
    const driveMin = Number.isFinite(sec) ? Math.max(0, Math.round(sec / 60)) : 0
    if (Number.isFinite(sec)) driveSec += sec
    clock += driveMin
    const arrive = clock
    const hard = parseHardTimeMinutes(v.hardTime)
    const earliest = hard ?? windowStartMin[v.timeWindow]
    const serviceStart = Math.max(arrive, earliest)
    idleMin += Math.max(0, serviceStart - arrive)
    const deadline = hard ?? windowEndMin[v.timeWindow]
    if (arrive <= deadline) onTime += 1
    else late += 1
    clock = serviceStart + Math.max(1, v.durationMin || 30)
    cur = idx
    prevHousehold = v.householdId
  }

  // Return home
  if (ordered.length > 0) {
    const sec = driveSeconds(durations, cur, homeIdx)
    if (Number.isFinite(sec)) driveSec += sec
  }

  return {
    driveMin: Math.round(driveSec / 60),
    idleMin,
    late,
    onTime,
    stops: ordered.length,
    accuracy: ordered.length ? onTime / ordered.length : 1,
    clockEnd: clock,
    endIdx: cur,
  }
}

const APPROACHES = [
  {
    id: 'seed-order',
    name: 'Seed / board order',
    blurb: 'Week-47 seed stop order within each window (manual baseline).',
  },
  {
    id: 'legacy-haversine-nn',
    name: 'Legacy haversine NN',
    blurb: 'Pre–PR #19: westernmost start, crow-flies nearest neighbor.',
  },
  {
    id: 'current-matrix-nn',
    name: 'Current matrix NN',
    blurb: 'Production (PR #19): Home-anchored road-matrix NN per window.',
  },
  {
    id: 'matrix-nn-2opt',
    name: 'Matrix NN + 2-opt',
    blurb: 'Road NN then 2-opt edge swaps minimizing band drive seconds.',
  },
  {
    id: 'matrix-exact-drive',
    name: 'Exact min-drive TSP',
    blurb: 'Enumerate free-stop permutations; min road drive per band.',
  },
  {
    id: 'matrix-exact-score',
    name: 'Exact time-aware score',
    blurb:
      'Enumerate free permutations; minimize drive + idle + late penalty.',
  },
]

function scoreTotals(m) {
  return m.driveMin + m.idleMin + LATE_PENALTY * m.late
}

async function main() {
  const wantJson = process.argv.includes('--json')
  const { points, indexByHousehold, homeIdx } = buildPoints(fixture.households)
  const matrix = await fetchOsrmMatrix(points)

  const byHh = new Map(fixture.households.map((h) => [h.id, h]))
  const visitIdx = new Map()
  for (const v of fixture.visits) {
    const hi = indexByHousehold.get(v.householdId)
    if (hi != null) visitIdx.set(v.id, hi)
  }

  const ctx = {
    visitIdx,
    durations: matrix.durations,
    homeIdx,
    byHh,
    windowStartMin: fixture.windowStartMin,
    windowEndMin: fixture.windowEndMin,
  }

  const days = [...new Set(fixture.visits.map((v) => v.day))]
  const results = []

  for (const approach of APPROACHES) {
    const perDay = []
    let driveMin = 0
    let idleMin = 0
    let late = 0
    let onTime = 0
    let stops = 0

    for (const day of days) {
      const dayVisits = fixture.visits.filter((v) => v.day === day)
      const ordered = optimizeDay(dayVisits, ctx, approach.id)
      const metrics = simulateRoute(
        ordered,
        visitIdx,
        matrix.durations,
        homeIdx,
        fixture.windowStartMin,
        fixture.windowEndMin,
        byHh,
      )
      perDay.push({
        day,
        order: ordered.map((v) => `${v.householdId}@${v.timeWindow}`),
        ...metrics,
      })
      driveMin += metrics.driveMin
      idleMin += metrics.idleMin
      late += metrics.late
      onTime += metrics.onTime
      stops += metrics.stops
    }

    const totals = {
      driveMin,
      idleMin,
      late,
      onTime,
      stops,
      accuracy: stops ? onTime / stops : 1,
      composite: driveMin + idleMin + LATE_PENALTY * late,
    }
    results.push({ ...approach, totals, perDay })
  }

  // Rank for reporting: accuracy ↓, then drive+idle ↑, then drive ↑
  const efficiency = (t) => t.driveMin + t.idleMin
  const ranked = [...results].sort((a, b) => {
    const acc = b.totals.accuracy - a.totals.accuracy
    if (Math.abs(acc) > 1e-9) return acc
    const ef = efficiency(a.totals) - efficiency(b.totals)
    if (Math.abs(ef) > 1e-9) return ef
    return a.totals.driveMin - b.totals.driveMin
  })

  const current = results.find((r) => r.id === 'current-matrix-nn')
  /**
   * Adopt only on Pareto improvement vs current:
   * accuracy ≥, drive ≤, idle ≤, and strictly better on at least one.
   * Equal-weighted composite alone is not enough — trading +drive for −idle
   * is a bad default for dispatch (fuel/wear vs optional wait).
   */
  const adoptable = results.filter((r) => {
    if (r.id === 'current-matrix-nn') return false
    const t = r.totals
    const c = current.totals
    if (t.accuracy + 1e-9 < c.accuracy) return false
    if (t.driveMin > c.driveMin + 0.5) return false
    if (t.idleMin > c.idleMin + 0.5) return false
    return (
      t.accuracy > c.accuracy + 1e-9 ||
      t.driveMin + 0.5 < c.driveMin ||
      t.idleMin + 0.5 < c.idleMin
    )
  })
  const paretoWinner = [...adoptable].sort((a, b) => {
    const ef = efficiency(a.totals) - efficiency(b.totals)
    if (Math.abs(ef) > 1e-9) return ef
    return a.totals.driveMin - b.totals.driveMin
  })[0]

  const reportLeader = ranked[0]
  const decision = paretoWinner
    ? {
        implement: paretoWinner.id,
        reason: `${paretoWinner.name} Pareto-dominates current (accuracy/drive/idle).`,
      }
    : {
        implement: null,
        keep: 'current-matrix-nn',
        reason:
          reportLeader.id === 'current-matrix-nn'
            ? 'Current matrix NN leads on accuracy and efficiency.'
            : `${reportLeader.name} leads on equal-weighted composite or idle, but does not Pareto-beat current (would raise drive or idle). Keeping Home-anchored matrix NN.`,
        improveNext: [
          'Geocode TBD households (Frank, Nico, Amy, Milo/Marley) so weekend sits enter the matrix',
          'Optional later: traffic-aware Google Distance Matrix if business scale justifies billing',
          'Duo split: optimize Chase vs Christina assignment before stop order',
          'Optional: time-aware exact search as an opt-in when idle reduction is preferred over min drive',
        ],
      }

  const summary = {
    fixture: fixture.label,
    provider: matrix.provider,
    latePenaltyMin: LATE_PENALTY,
    approaches: results.map((r) => ({
      id: r.id,
      name: r.name,
      totals: {
        ...r.totals,
        drivePlusIdle: efficiency(r.totals),
      },
    })),
    ranked: ranked.map((r) => r.id),
    reportLeader: reportLeader.id,
    current: { ...current.totals, drivePlusIdle: efficiency(current.totals) },
    decision,
    sampleTueOrders: Object.fromEntries(
      results.map((r) => {
        const tue = r.perDay.find((d) => d.day === 'tue')
        return [r.id, tue?.order ?? []]
      }),
    ),
  }

  const outDir = join(root, 'scripts/fixtures')
  mkdirSync(outDir, { recursive: true })
  const outPath = join(outDir, 'week47-bakeoff-results.json')
  writeFileSync(outPath, JSON.stringify(summary, null, 2))

  if (wantJson) {
    console.log(JSON.stringify(summary, null, 2))
    return
  }

  console.log(`Legacy K9 routing bakeoff — ${fixture.label}`)
  console.log(`Travel provider: ${matrix.provider}`)
  console.log(`Composite = driveMin + idleMin + ${LATE_PENALTY}×late\n`)
  console.log(
    'Approach'.padEnd(28) +
      'Drive'.padStart(8) +
      'Idle'.padStart(8) +
      'D+I'.padStart(8) +
      'Late'.padStart(6) +
      'Acc%'.padStart(8) +
      'Cmp'.padStart(8),
  )
  for (const r of ranked) {
    const t = r.totals
    const mark =
      r.id === 'current-matrix-nn' && !paretoWinner
        ? ' ← keep'
        : paretoWinner && r.id === paretoWinner.id
          ? ' ← adopt'
          : ''
    console.log(
      r.name.padEnd(28) +
        String(t.driveMin).padStart(8) +
        String(t.idleMin).padStart(8) +
        String(efficiency(t)).padStart(8) +
        String(t.late).padStart(6) +
        (t.accuracy * 100).toFixed(1).padStart(7) +
        '%' +
        String(t.composite).padStart(7) +
        mark,
    )
  }
  console.log('\nDecision:', decision)
  console.log(`Wrote ${outPath}`)

  if (process.argv.includes('--assert-keep-current')) {
    if (decision.implement) {
      console.error(
        `\nASSERT FAIL: bakeoff wants to implement ${decision.implement}; expected keep current.`,
      )
      process.exit(1)
    }
    if (current.totals.driveMin > Math.min(...results.map((r) => r.totals.driveMin))) {
      console.error('\nASSERT FAIL: current is no longer best (or tied) on drive.')
      process.exit(1)
    }
    console.log('\nASSERT OK: keep current-matrix-nn; best/tied drive.')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
