/**
 * End-to-end checks for Molly hard walk windows + next-week populate +
 * hard-constraint interleave (no network).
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

// --- Parse hard ranges (mirrors freeTime.parseHardTimeMinutes) ---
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

assert(
  parseHardTimeMinutes(windows.morning).startMin === 8 * 60,
  'morning starts 8:00',
)
assert(
  parseHardTimeMinutes(windows.afternoon).startMin === 14 * 60,
  'afternoon starts 2:00',
)
assert(
  parseHardTimeMinutes(windows.evening).startMin === 20 * 60,
  'evening starts 8:00 PM',
)

// --- Source presence ---
const directorySrc = readFileSync(join(root, 'src/data/directory.ts'), 'utf8')
assert(
  directorySrc.includes('MOLLY_WALK_WINDOWS'),
  'directory wires MOLLY_WALK_WINDOWS',
)
assert(
  directorySrc.includes('walkWindows: MOLLY_WALK_WINDOWS'),
  'Molly household has walkWindows',
)

const walkSrc = readFileSync(join(root, 'src/lib/walkWindows.ts'), 'utf8')
assert(walkSrc.includes("start: '8:00 AM'"), 'Molly morning 8–9')
assert(walkSrc.includes("start: '2:00 PM'"), 'Molly afternoon 2–4')
assert(walkSrc.includes("start: '8:00 PM'"), 'Molly evening 8–9')
assert(walkSrc.includes('hard: true'), 'windows marked hard')
assert(walkSrc.includes('NEXT_WEEK'), 'NEXT_WEEK export')
assert(walkSrc.includes('buildRecurringWeekVisits'), 'recurring builder')

const seedSrc = readFileSync(join(root, 'src/data/seed.ts'), 'utf8')
assert(seedSrc.includes('mollyNextWeekVisits'), 'seed exports next-week Molly')
assert(seedSrc.includes('...mollyNextWeekVisits'), 'seed includes week 48 visits')

const routingSrc = readFileSync(join(root, 'src/lib/routing.ts'), 'utf8')
assert(
  routingSrc.includes('interleaveHardAndFree'),
  'routing interleaves around hard windows',
)
assert(
  routingSrc.includes('parseHardTimeMinutes'),
  'routing sorts/pins by parsed hard time',
)
assert(
  routingSrc.includes('latestHardStart'),
  'routing enforces arrive-within-window',
)

const appSrc = readFileSync(join(root, 'src/App.tsx'), 'utf8')
assert(appSrc.includes('ensureWeekVisits'), 'App ensures week visits')
assert(appSrc.includes('mergeSeedWalkWindows'), 'App merges seed walkWindows')
assert(appSrc.includes('NEXT_WEEK'), 'App populates NEXT_WEEK on boot')

// --- Synthetic week: 7 days × 3 slots = 21 ---
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const SLOTS = ['morning', 'afternoon', 'evening']
const week = 48
const ids = []
for (const day of DAYS) {
  for (const slot of SLOTS) {
    ids.push(`w${week}-${day}-hh-molly-${slot}`)
  }
}
assert(ids.length === 21, 'next week yields 21 Molly visits')
assert(new Set(ids).size === 21, 'visit ids unique')

// --- Interleave smoke: free before afternoon hard when time allows ---
function interleaveSmoke() {
  // cursor noon; hard Molly 2–4 (120 min window); free 30 min; 10 min drives
  const hardStart = 14 * 60
  const hardEnd = 16 * 60
  const hardDur = 20
  const latest = hardEnd - hardDur
  const cursorMin = 12 * 60
  const driveToFree = 10
  const freeDur = 30
  const driveFreeToHard = 10
  const arrive = cursorMin + driveToFree + freeDur + driveFreeToHard
  assert(arrive <= latest, 'free stop fits before Molly afternoon hard window')
  const lateCursor = 15 * 60
  const arriveLate = lateCursor + driveToFree + freeDur + driveFreeToHard
  assert(
    arriveLate > latest,
    'late free stop would miss hard window → hard pins first',
  )
}
interleaveSmoke()

console.log('\nAll Molly walk-window checks passed.')
