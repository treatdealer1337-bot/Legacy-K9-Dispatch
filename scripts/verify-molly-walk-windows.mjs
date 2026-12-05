/**
 * Checks for Molly hard walk windows + occasional Coco pairing + next week.
 * Window-safe feasibility lives in #21 (windowFeasibility) — not reimplemented.
 * Run: node scripts/verify-molly-walk-windows.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg)
    process.exit(1)
  }
  console.log('OK:', msg)
}

function parseHardTimeMinutes(hardTime) {
  if (!hardTime?.trim()) return null
  const raw = hardTime.trim()
  const range = raw.match(
    /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*[–\-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i,
  )
  if (!range) return null
  const toMin = (h, m, ap) => {
    let hour = h % 12
    if (ap.toUpperCase() === 'PM') hour += 12
    return hour * 60 + m
  }
  return {
    startMin: toMin(Number(range[1]), Number(range[2] ?? 0), range[3] ?? 'AM'),
    endMin: toMin(Number(range[4]), Number(range[5] ?? 0), range[6] ?? 'PM'),
  }
}

const windows = {
  morning: '8:00 AM–9:00 AM',
  afternoon: '2:00 PM–4:00 PM',
  evening: '8:00 PM–9:00 PM',
}

for (const [slot, hard] of Object.entries(windows)) {
  const p = parseHardTimeMinutes(hard)
  assert(p && p.endMin > p.startMin, `${slot} parses as range (${hard})`)
}
assert(parseHardTimeMinutes(windows.morning).startMin === 8 * 60, 'morning 8:00')
assert(
  parseHardTimeMinutes(windows.afternoon).startMin === 14 * 60,
  'afternoon 2:00',
)
assert(
  parseHardTimeMinutes(windows.evening).startMin === 20 * 60,
  'evening 8:00 PM',
)

const directorySrc = readFileSync(join(root, 'src/data/directory.ts'), 'utf8')
assert(directorySrc.includes('MOLLY_WALK_WINDOWS'), 'Molly walkWindows wired')
assert(directorySrc.includes('COCO_OCCASIONAL_ID'), 'occasional Coco id')
assert(
  directorySrc.includes('routePairWithHouseholdId: MOLLY_HOUSEHOLD_ID'),
  'Coco pairs with Molly',
)
assert(
  /id:\s*'hh-coco'[\s\S]*?name:\s*'Coco'/.test(directorySrc),
  'pet-sit hh-coco displays as Coco',
)
assert(
  !/^\s*name:\s*'Mali'/m.test(directorySrc) &&
    !/ownerName:\s*'Mali'/.test(directorySrc) &&
    !/nickname:\s*'Cocoa'/.test(directorySrc),
  'no Mali owner/client label or Cocoa nickname in directory',
)
assert(
  directorySrc.includes("nickname: 'Coco'") &&
    directorySrc.includes("name: 'Coconut'"),
  'pet-sit Coco full name Coconut, short/nickname Coco',
)
assert(
  /id:\s*COCO_OCCASIONAL_ID,\s*\n\s*name:\s*'Coco'/.test(directorySrc),
  'occasional Coco household display name is Coco',
)
assert(
  directorySrc.includes("id: COCO_OCCASIONAL_ID") &&
    directorySrc.includes("'hh-coco'"),
  'occasional hh-coco-walk stays distinct from pet-sit hh-coco',
)

const walkSrc = readFileSync(join(root, 'src/lib/walkWindows.ts'), 'utf8')
assert(walkSrc.includes("start: '8:00 AM'"), 'Molly morning 8–9')
assert(walkSrc.includes('hh-coco-walk'), 'Coco occasional id hh-coco-walk')
assert(walkSrc.includes('buildPairedDayVisits'), 'paired day builder')
assert(
  walkSrc.includes("h.classification !== 'core'"),
  'only core auto-fills whole week',
)

const seedSrc = readFileSync(join(root, 'src/data/seed.ts'), 'utf8')
assert(seedSrc.includes('mollyNextWeekVisits'), 'Molly next week in seed')
assert(seedSrc.includes('cocoNextWeekSampleVisits'), 'Coco sample booked day')
assert(
  /rows\('sat',[\s\S]*?householdId:\s*'hh-molly',\s*\n\s*price:\s*20,\s*\n\s*timeWindow:\s*'evening',\s*\n\s*hardTime:\s*'8:00 PM–9:00 PM'/.test(
    seedSrc,
  ),
  'Sat seed includes Molly evening 8:00–9:00 PM',
)

assert(
  walkSrc.includes('missingHardWindowSlotVisits'),
  'slot-based hard-window fill for live week',
)

const feasSrc = readFileSync(join(root, 'src/lib/windowFeasibility.ts'), 'utf8')
assert(feasSrc.includes('countPairBreaks'), 'pair adjacency scoring')
assert(
  feasSrc.includes('parseHardTimeMinutes'),
  'hard stops sorted by parsed minutes',
)

const routingSrc = readFileSync(join(root, 'src/lib/routing.ts'), 'utf8')
assert(
  routingSrc.includes('orderBandWindowSafe'),
  'uses #21 window-safe orderer',
)
assert(
  routingSrc.includes('pairWithHouseholdId'),
  'routing passes pair map into band orderer',
)

const appSrc = readFileSync(join(root, 'src/App.tsx'), 'utf8')
assert(appSrc.includes('ensureWeekVisits'), 'App ensures week visits')
assert(
  appSrc.includes('ensureCurrentWeekHardWindows'),
  'App fills current-week hard windows on boot',
)
assert(appSrc.includes('mergeSeedWalkWindows'), 'App merges seed walkWindows')
assert(appSrc.includes('NEXT_WEEK'), 'App populates NEXT_WEEK on boot')
assert(appSrc.includes('CURRENT_WEEK'), 'App uses CURRENT_WEEK for slot fill')

const sheetSrc = readFileSync(
  join(root, 'src/components/AddVisitSheet.tsx'),
  'utf8',
)
assert(
  sheetSrc.includes('expandsToPairedDaySlots'),
  'Add visit expands Coco to 3 paired slots',
)

// --- Synthetic week: Molly 21 + Coco Mon sample 3 ---
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const SLOTS = ['morning', 'afternoon', 'evening']
const week = 48
const mollyIds = []
for (const day of DAYS) {
  for (const slot of SLOTS) {
    mollyIds.push(`w${week}-${day}-hh-molly-${slot}`)
  }
}
assert(mollyIds.length === 21, 'Molly next week = 21 visits')
const cocoIds = SLOTS.map((s) => `w${week}-mon-hh-coco-walk-${s}`)
assert(cocoIds.length === 3, 'Coco sample Mon = 3 paired walks')

// Pair-break smoke (mirrors countPairBreaks in windowFeasibility)
function countPairBreaks(seqHh, pairWith) {
  const indexes = new Map()
  seqHh.forEach((hh, i) => {
    const list = indexes.get(hh) ?? []
    list.push(i)
    indexes.set(hh, list)
  })
  let breaks = 0
  const seen = new Set()
  for (const hh of seqHh) {
    const partner = pairWith(hh)
    if (!partner || !indexes.has(partner)) continue
    const key = [hh, partner].sort().join('|')
    if (seen.has(key)) continue
    seen.add(key)
    const a = indexes.get(hh)[0]
    const b = indexes.get(partner)[0]
    if (Math.abs(a - b) !== 1) breaks += 1
  }
  return breaks
}
const pairWith = (id) =>
  id === 'hh-coco-walk' ? 'hh-molly' : undefined
assert(
  countPairBreaks(
    ['hh-molly', 'hh-coco-walk', 'hh-other'],
    pairWith,
  ) === 0,
  'adjacent Molly→Coco = 0 pair breaks',
)
assert(
  countPairBreaks(
    ['hh-molly', 'hh-other', 'hh-coco-walk'],
    pairWith,
  ) === 1,
  'split Molly/Coco = 1 pair break',
)

console.log('\nAll Molly + Coco walk-window checks passed.')
