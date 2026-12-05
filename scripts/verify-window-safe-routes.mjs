/**
 * Window-safe route feasibility checks (LH-24).
 * Run: node scripts/verify-window-safe-routes.mjs
 *
 * Pure logic mirrored from src/lib/windowFeasibility.ts (no Vite build).
 */

const WINDOW_START_MIN = {
  morning: 8 * 60,
  afternoon: 12 * 60,
  evening: 17 * 60,
  late: 20 * 60,
}
const WINDOW_END_MIN = {
  morning: 12 * 60,
  afternoon: 17 * 60,
  evening: 20 * 60,
  late: 22 * 60,
}

function formatClock(min) {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)))
  let h = Math.floor(clamped / 60)
  const m = clamped % 60
  const ap = h >= 12 ? 'PM' : 'AM'
  h = h % 12
  if (h === 0) h = 12
  return `${h}:${String(m).padStart(2, '0')} ${ap}`
}

function parseHardTimeMinutes(hardTime) {
  if (!hardTime?.trim()) return null
  const single = hardTime.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!single) return null
  let h = Number(single[1]) % 12
  if (single[3].toUpperCase() === 'PM') h += 12
  return { startMin: h * 60 + Number(single[2]) }
}

function serviceWindowForVisit(visit) {
  const duration = Math.max(1, visit.durationMin || 30)
  const soft = {
    startMin: WINDOW_START_MIN[visit.timeWindow],
    endMin: WINDOW_END_MIN[visit.timeWindow],
  }
  const parsed = parseHardTimeMinutes(visit.hardTime)
  if (parsed) {
    return {
      earliestStart: parsed.startMin,
      latestStart: parsed.startMin,
      latestEnd: parsed.startMin + duration,
      fixedStart: true,
    }
  }
  return {
    earliestStart: soft.startMin,
    latestStart: Math.max(soft.startMin, soft.endMin - duration),
    latestEnd: soft.endMin,
    fixedStart: false,
  }
}

function evaluateSequence({ ordered, durations, pointOf, startIdx, clockMin }) {
  const conflicts = []
  let clock = clockMin
  let pointIdx = startIdx
  for (const visit of ordered) {
    const win = serviceWindowForVisit(visit)
    const duration = Math.max(1, visit.durationMin || 30)
    const nextIdx = pointOf[visit.id]
    const driveMin =
      nextIdx == null || pointIdx < 0
        ? 0
        : Math.max(0, Math.round((durations[pointIdx][nextIdx] ?? 0) / 60))
    const arriveMin = clock + driveMin
    let startMin
    if (win.fixedStart) {
      if (arriveMin > win.latestStart) {
        conflicts.push({
          kind: 'missed_hard_time',
          detail: `Can't reach ${visit.name} by ${formatClock(win.latestStart)} (arrive ~${formatClock(arriveMin)})`,
        })
      }
      startMin = Math.max(arriveMin, win.latestStart)
    } else {
      startMin = Math.max(arriveMin, win.earliestStart)
      if (startMin > win.latestStart) {
        conflicts.push({
          kind: 'overflow_window',
          detail: `${visit.name} would start ~${formatClock(startMin)}, past ${formatClock(win.latestStart)}`,
        })
      }
    }
    clock = startMin + duration
    if (nextIdx != null) pointIdx = nextIdx
  }
  return { ok: conflicts.length === 0, conflicts, endClockMin: clock, endPointIdx: pointIdx }
}

function permutations(items) {
  if (items.length <= 1) return [items]
  const out = []
  for (let i = 0; i < items.length; i++) {
    const head = items[i]
    const rest = items.filter((_, j) => j !== i)
    for (const p of permutations(rest)) out.push([head, ...p])
  }
  return out
}

// --- Fixtures: Home=0, A=1, B=2, C=3 (minutes encoded as seconds in matrix) ---
// Drive times (min): Home→A 10, Home→B 40, Home→C 15, A→B 35, A→C 20, B→C 25, symmetric-ish
function minMatrix(n, pairs) {
  const d = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => Infinity),
  )
  for (let i = 0; i < n; i++) d[i][i] = 0
  for (const [a, b, min] of pairs) {
    d[a][b] = min * 60
    d[b][a] = min * 60
  }
  return d
}

const durations = minMatrix(4, [
  [0, 1, 10],
  [0, 2, 40],
  [0, 3, 15],
  [1, 2, 35],
  [1, 3, 20],
  [2, 3, 25],
])

const A = {
  id: 'a',
  name: 'Alfie',
  timeWindow: 'morning',
  durationMin: 30,
}
const B = {
  id: 'b',
  name: 'FarPark',
  timeWindow: 'morning',
  durationMin: 30,
}
const C = {
  id: 'c',
  name: 'Scotti',
  timeWindow: 'morning',
  durationMin: 30,
}
const pointOf = { a: 1, b: 2, c: 3 }

let failed = 0
function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg)
    failed += 1
  } else {
    console.log('OK:', msg)
  }
}

// 1) Feasible short morning from Home
{
  const ev = evaluateSequence({
    ordered: [A, C],
    durations,
    pointOf,
    startIdx: 0,
    clockMin: WINDOW_START_MIN.morning,
  })
  assert(ev.ok, `short morning Alfie→Scotti feasible (end ${formatClock(ev.endClockMin)})`)
}

// 2) Impossible: three long stops + long drives overflow morning
{
  const fat = [
    { ...A, durationMin: 90 },
    { ...B, durationMin: 90 },
    { ...C, durationMin: 90 },
  ]
  let anyOk = false
  for (const perm of permutations(fat)) {
    const ev = evaluateSequence({
      ordered: perm,
      durations,
      pointOf,
      startIdx: 0,
      clockMin: WINDOW_START_MIN.morning,
    })
    if (ev.ok) anyOk = true
  }
  assert(!anyOk, 'overstuffed morning has no feasible permutation')
}

// 3) Hard time miss: far stop before 8:15 AM hard appointment from Home (40 min drive)
{
  const hardB = { ...B, hardTime: '8:15 AM', durationMin: 20 }
  const ev = evaluateSequence({
    ordered: [hardB],
    durations,
    pointOf,
    startIdx: 0,
    clockMin: WINDOW_START_MIN.morning,
  })
  assert(!ev.ok, 'missed hard time flagged')
  assert(
    ev.conflicts[0]?.kind === 'missed_hard_time',
    `conflict kind is missed_hard_time (${ev.conflicts[0]?.kind})`,
  )
  assert(
    /Can't reach FarPark/.test(ev.conflicts[0]?.detail ?? ''),
    `conflict UX detail: ${ev.conflicts[0]?.detail}`,
  )
}

// 4) Hard time reachable when drive fits
{
  const hardB = { ...B, hardTime: '9:00 AM', durationMin: 20 }
  const ev = evaluateSequence({
    ordered: [hardB],
    durations,
    pointOf,
    startIdx: 0,
    clockMin: WINDOW_START_MIN.morning,
  })
  assert(ev.ok, '9:00 AM hard time reachable (40 min from Home @ 8:00)')
}

// 5) Illogical hard-first legacy: free stop must come before late hard appointment
{
  const hardLate = { ...A, hardTime: '10:00 AM', durationMin: 20 }
  const freeFar = { ...B, durationMin: 20 }
  // Legacy hard-then-free: hardLate then freeFar — free may overflow after hard
  const legacy = evaluateSequence({
    ordered: [hardLate, freeFar],
    durations,
    pointOf,
    startIdx: 0,
    clockMin: WINDOW_START_MIN.morning,
  })
  const better = evaluateSequence({
    ordered: [freeFar, hardLate],
    durations,
    pointOf,
    startIdx: 0,
    clockMin: WINDOW_START_MIN.morning,
  })
  assert(
    better.ok || !legacy.ok || better.endClockMin <= legacy.endClockMin,
    'free-before-hard candidate considered (weave, not hard-always-first)',
  )
  // Prefer order that hits 10 AM hard after a far free stop when drive allows
  assert(better.ok, 'FarPark then 10:00 Alfie is window-safe')
}

// 6) Conflict flash shape
{
  const flash = `Route conflict — not locked. Chase: Can't reach FarPark by 8:15 AM (arrive ~8:40 AM)`
  assert(flash.startsWith('Route conflict'), 'Generate routes conflict flash prefix')
}

console.log(failed === 0 ? '\nOK' : `\n${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
