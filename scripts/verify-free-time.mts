/**
 * End-to-end checks for free-time + buffer + shared/solo detection.
 * Run: node --experimental-strip-types scripts/verify-free-time.mts
 */
import {
  computeDayFreeTime,
  DEFAULT_HOME_CARE_BUFFER_MIN,
  estimateBusyBlocks,
  formatInterval,
  freeSlotsFromBusy,
  parseHardTimeMinutes,
} from '../src/lib/freeTime.ts'
import { buildFreeTimeNotices } from '../src/lib/freeTimeNotify.ts'
import type { Visit } from '../src/types.ts'

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg)
}

function visit(
  partial: Partial<Visit> & Pick<Visit, 'id' | 'householdId' | 'claimedBy'>,
): Visit {
  return {
    weekNumber: 49,
    day: 'fri',
    timeWindow: 'morning',
    durationMin: 30,
    price: 25,
    serviceType: 'walk',
    status: 'confirmed',
    ...partial,
  }
}

// --- parse hard times ---
assert(parseHardTimeMinutes('10:00 AM')?.startMin === 10 * 60, '10 AM')
assert(parseHardTimeMinutes('12–8')?.startMin === 12 * 60, '12–8 start')
assert(parseHardTimeMinutes('12–8')?.endMin === 20 * 60, '12–8 end')

// --- buffer carves free time ---
const busy = [{ startMin: 9 * 60, endMin: 10 * 60 }]
const free = freeSlotsFromBusy(busy, 30, 8 * 60, 12 * 60)
// gap before: 8:00–9:00 → after buffer 8:30–8:30? start+30=8:30, end-30=8:30 → 0 → drop
// gap after: 10:00–12:00 → 10:30–11:30
assert(free.length === 1, 'one free slot after buffer')
assert(free[0]!.startMin === 10 * 60 + 30, 'buffer after busy')
assert(free[0]!.endMin === 12 * 60 - 30, 'buffer before day end')

// --- shared overlap ---
const dayVisits: Visit[] = [
  visit({
    id: 'c1',
    householdId: 'hh-a',
    claimedBy: ['Chase'],
    hardTime: '9:00 AM',
    durationMin: 60,
  }),
  visit({
    id: 'k1',
    householdId: 'hh-b',
    claimedBy: ['Christina'],
    hardTime: '9:00 AM',
    durationMin: 60,
    timeWindow: 'morning',
  }),
  visit({
    id: 'c2',
    householdId: 'hh-c',
    claimedBy: ['Chase'],
    hardTime: '2:00 PM',
    durationMin: 30,
    timeWindow: 'afternoon',
  }),
]

const day = computeDayFreeTime(dayVisits, DEFAULT_HOME_CARE_BUFFER_MIN)
assert(day.bufferMin === 30, 'default buffer 30')
assert(day.shared.length >= 1, 'shared free exists')
// Both busy 9–10; free resumes after buffer → 10:30 …
assert(
  day.shared.some((s) => s.startMin === 10 * 60 + 30),
  `shared starts 10:30, got ${day.shared.map(formatInterval).join(', ')}`,
)

const chaseBusy = estimateBusyBlocks(dayVisits, 'Chase')
assert(chaseBusy.some((b) => b.startMin === 9 * 60), 'Chase busy at 9')
assert(chaseBusy.some((b) => b.startMin === 14 * 60), 'Chase busy at 2pm')

const noticesShared = buildFreeTimeNotices(49, 'fri', day, {
  homeCareBufferMin: 30,
  notifySharedFree: true,
  notifySoloFree: false,
})
assert(noticesShared.every((n) => n.kind === 'shared'), 'shared-only notices')
assert(noticesShared.length === day.shared.length, 'one notice per shared slot')

const noticesSolo = buildFreeTimeNotices(49, 'fri', day, {
  homeCareBufferMin: 30,
  notifySharedFree: false,
  notifySoloFree: true,
})
assert(noticesSolo.every((n) => n.kind === 'solo'), 'solo-only notices')
assert(noticesSolo.length > 0, 'solo notices when enabled')

// Unclaimed walks do not block free time
const withOpen = [
  ...dayVisits,
  visit({
    id: 'open',
    householdId: 'hh-open',
    claimedBy: [],
    hardTime: '11:00 AM',
    durationMin: 30,
  }),
]
const day2 = computeDayFreeTime(withOpen, 30)
assert(
  JSON.stringify(day2.shared) === JSON.stringify(day.shared),
  'unclaimed visits ignored for free time',
)

console.log('verify-free-time: ok')
console.log(
  `  default buffer=${DEFAULT_HOME_CARE_BUFFER_MIN}min · shared=${day.shared
    .map(formatInterval)
    .join(', ')}`,
)
console.log(
  `  chaseSolo=${day.chaseSolo.map(formatInterval).join(', ') || '(none)'}`,
)
console.log(
  `  christinaSolo=${day.christinaSolo.map(formatInterval).join(', ') || '(none)'}`,
)
