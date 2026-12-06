import type { DayId, TimeWindow, Visit, VisitStatus } from '../types'
import { directory } from './directory'
import {
  buildPairedDayVisits,
  buildRecurringWeekVisits,
  COCO_OCCASIONAL_ID,
  NEXT_WEEK,
} from '../lib/walkWindows'
import { resolveDuration } from '../utils'

type SeedRow = {
  householdId: string
  /** Kept on the record for later — not shown in the UI yet */
  price: number
  timeWindow: TimeWindow
  hardTime?: string
  serviceType?: Visit['serviceType']
  notes?: string
  status: VisitStatus
  seriesId?: string
  /** Override duration when a stay is longer than household customDurationMin defaults */
  durationMin?: number
}

function rows(day: DayId, items: SeedRow[]): Visit[] {
  return items.map((item, i) => {
    const household = directory.find((h) => h.id === item.householdId)
    const serviceType = item.serviceType ?? household?.defaultService ?? 'walk'
    return {
      id: `w47-${day}-${item.householdId}-${i}`,
      weekNumber: 47,
      householdId: item.householdId,
      day,
      timeWindow: item.timeWindow,
      hardTime: item.hardTime,
      price: item.price,
      // 30 min default; Molly (and any customDurationMin) wins via resolveDuration
      durationMin:
        item.durationMin ?? resolveDuration(household, serviceType),
      serviceType,
      status: item.status,
      claimedBy: [],
      notes: item.notes,
      seriesId: item.seriesId,
    }
  })
}

const done: VisitStatus = 'completed'
const open: VisitStatus = 'confirmed'
const needsApproval: VisitStatus = 'requested'

/**
 * Fri `requested` visits for Actionable Items badge demos (Scotti / Shyla).
 *
 * Gate uses inline `import.meta.env.*` so Vite can dead-code the rows out of
 * production bundles (a helper call is not constant-folded).
 */
export const k9BadgeDemoRequestedVisits: Visit[] =
  import.meta.env.PROD || import.meta.env.MODE === 'production'
    ? []
    : import.meta.env.DEV === true ||
        import.meta.env.VITE_K9_TEST_SEED === 'true'
      ? rows('fri', [
          {
            householdId: 'hh-scotti',
            price: 20,
            timeWindow: 'evening',
            status: needsApproval,
            notes: 'Client request — pending Legacy K9 approval (test seed)',
          },
          {
            householdId: 'hh-shyla',
            price: 20,
            timeWindow: 'late',
            status: needsApproval,
            notes: 'Voice add — pending Legacy K9 approval (test seed)',
          },
        ])
      : []

const mollyHousehold = directory.find((h) => h.id === 'hh-molly')!
const cocoOccasional = directory.find((h) => h.id === COCO_OCCASIONAL_ID)!

/** Week 48 — Molly hard walk windows (morning / afternoon / evening × 7 days). */
export const mollyNextWeekVisits: Visit[] = buildRecurringWeekVisits(
  mollyHousehold,
  NEXT_WEEK,
)

/**
 * Week 48 sample booked day for occasional Coco (Mon) — three walks paired
 * with Molly’s bands. Other days stay empty until booked.
 */
export const cocoNextWeekSampleVisits: Visit[] = buildPairedDayVisits(
  cocoOccasional,
  NEXT_WEEK,
  'mon',
)

/** Week 47 schedule — bones only; price stored, duration = 30 unless client says otherwise */
export const seedVisits: Visit[] = [
  ...rows('mon', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    { householdId: 'hh-milo-marley', price: 64, timeWindow: 'morning', status: done },
    { householdId: 'hh-scotti', price: 20, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-shyla', price: 20, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'late', status: done },
  ]),

  ...rows('tue', [
    {
      householdId: 'hh-molly',
      price: 120,
      timeWindow: 'morning',
      serviceType: 'extended',
      status: done,
    },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'morning', status: done },
    { householdId: 'hh-rocco', price: 25, timeWindow: 'morning', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    {
      householdId: 'hh-neville',
      price: 150,
      timeWindow: 'evening',
      serviceType: 'crew',
      status: done,
    },
  ]),

  ...rows('wed', [
    {
      householdId: 'hh-neville',
      price: 55,
      timeWindow: 'morning',
      serviceType: 'crew',
      status: done,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'morning', status: done },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    { householdId: 'hh-alfie', price: 25, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'late', status: done },
  ]),

  ...rows('thu', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'morning', status: done },
    {
      householdId: 'hh-zoey',
      price: 25,
      timeWindow: 'morning',
      hardTime: '10:00 AM',
      status: done,
    },
    { householdId: 'hh-rocco', price: 25, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: done },
    { householdId: 'hh-molly', price: 20, timeWindow: 'late', status: done },
  ]),

  ...rows('fri', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: done },
    {
      householdId: 'hh-zoey',
      price: 25,
      timeWindow: 'morning',
      hardTime: '8:00 AM',
      status: done,
    },
    { householdId: 'hh-drogo-mia', price: 35, timeWindow: 'morning', status: done },
    { householdId: 'hh-alfie', price: 50, timeWindow: 'afternoon', status: open },
    { householdId: 'hh-winnie-willow', price: 35, timeWindow: 'afternoon', status: open },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: open },
    {
      householdId: 'hh-rocco',
      price: 25,
      timeWindow: 'evening',
      hardTime: '8:00 PM',
      status: open,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: open },
  ]),

  ...rows('sat', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: open },
    {
      householdId: 'hh-coco',
      price: 25,
      timeWindow: 'morning',
      serviceType: 'pet_sit',
      seriesId: 'sit-coco-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-frank',
      price: 28,
      timeWindow: 'morning',
      serviceType: 'pet_sit',
      seriesId: 'sit-frank-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-nico',
      price: 47,
      timeWindow: 'morning',
      serviceType: 'pet_sit',
      seriesId: 'sit-nico-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-coco',
      price: 25,
      timeWindow: 'afternoon',
      serviceType: 'pet_sit',
      seriesId: 'sit-coco-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-reese',
      price: 25,
      timeWindow: 'afternoon',
      hardTime: '5:00 PM',
      status: open,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: open },
    {
      householdId: 'hh-frank',
      price: 28,
      timeWindow: 'afternoon',
      serviceType: 'pet_sit',
      seriesId: 'sit-frank-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-nico',
      price: 47,
      timeWindow: 'afternoon',
      serviceType: 'pet_sit',
      seriesId: 'sit-nico-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-amy',
      price: 75,
      timeWindow: 'afternoon',
      hardTime: '12–8',
      serviceType: 'pet_sit',
      durationMin: 480,
      notes: 'All-day stay · 12 midday–8 PM',
      seriesId: 'sit-amy-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-coco',
      price: 25,
      timeWindow: 'evening',
      serviceType: 'pet_sit',
      seriesId: 'sit-coco-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-frank',
      price: 28,
      timeWindow: 'evening',
      serviceType: 'pet_sit',
      seriesId: 'sit-frank-w47-sat',
      status: open,
    },
    {
      householdId: 'hh-nico',
      price: 47,
      timeWindow: 'evening',
      serviceType: 'pet_sit',
      seriesId: 'sit-nico-w47-sat',
      status: open,
    },
    {
      // End-of-night Molly hard window (8:00–9:00 PM) — was missing on Sat
      householdId: 'hh-molly',
      price: 20,
      timeWindow: 'evening',
      hardTime: '8:00 PM–9:00 PM',
      status: open,
    },
  ]),

  ...rows('sun', [
    { householdId: 'hh-molly', price: 20, timeWindow: 'morning', status: open },
    {
      householdId: 'hh-coco',
      price: 25,
      timeWindow: 'morning',
      serviceType: 'pet_sit',
      seriesId: 'sit-coco-w47-sun',
      status: open,
    },
    {
      householdId: 'hh-frank',
      price: 28,
      timeWindow: 'morning',
      serviceType: 'pet_sit',
      seriesId: 'sit-frank-w47-sun',
      status: open,
    },
    {
      householdId: 'hh-nico',
      price: 47,
      timeWindow: 'morning',
      serviceType: 'pet_sit',
      seriesId: 'sit-nico-w47-sun',
      status: open,
    },
    {
      householdId: 'hh-reese',
      price: 25,
      timeWindow: 'morning',
      hardTime: '9:00 AM',
      status: open,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'afternoon', status: open },
    {
      householdId: 'hh-coco',
      price: 25,
      timeWindow: 'afternoon',
      serviceType: 'pet_sit',
      seriesId: 'sit-coco-w47-sun',
      status: open,
    },
    {
      householdId: 'hh-frank',
      price: 28,
      timeWindow: 'afternoon',
      serviceType: 'pet_sit',
      seriesId: 'sit-frank-w47-sun',
      status: open,
    },
    {
      householdId: 'hh-nico',
      price: 47,
      timeWindow: 'afternoon',
      serviceType: 'pet_sit',
      seriesId: 'sit-nico-w47-sun',
      status: open,
    },
    { householdId: 'hh-molly', price: 20, timeWindow: 'evening', status: open },
    {
      householdId: 'hh-coco',
      price: 25,
      timeWindow: 'evening',
      serviceType: 'pet_sit',
      seriesId: 'sit-coco-w47-sun',
      status: open,
    },
    {
      householdId: 'hh-frank',
      price: 28,
      timeWindow: 'evening',
      serviceType: 'pet_sit',
      seriesId: 'sit-frank-w47-sun',
      status: open,
    },
    {
      householdId: 'hh-nico',
      price: 47,
      timeWindow: 'evening',
      serviceType: 'pet_sit',
      seriesId: 'sit-nico-w47-sun',
      status: open,
    },
    // Sun Dec 6 2026 — Chase: Drogo + Mia came through at 9:00 AM (no portal row)
    {
      householdId: 'hh-drogo-mia',
      price: 35,
      timeWindow: 'morning',
      hardTime: '9:00 AM',
      status: open,
      notes: 'Walk · Drogo + Mia · confirmed for Sunday Dec 6',
    },
    // Sun Dec 6 2026 — Reese evening window; exact time TBD (Chase will confirm)
    {
      householdId: 'hh-reese',
      price: 25,
      timeWindow: 'evening',
      hardTime: 'TBD',
      status: open,
      notes: 'Evening walk · exact time TBD (Chase to confirm)',
    },
  ]),

  // Next week: Molly’s three hard daily walk windows (7 × morning/afternoon/evening)
  ...mollyNextWeekVisits,
  // Next week sample: occasional Coco booked Monday (paired with Molly)
  ...cocoNextWeekSampleVisits,
]

const k9BadgeDemoVisitIds = new Set(
  k9BadgeDemoRequestedVisits.map((v) => v.id),
)

/** True when this visit id is a gated badge-demo row (never sync to remote). */
export function isK9TestSeedVisitId(id: string): boolean {
  return k9BadgeDemoVisitIds.has(id)
}

/**
 * Merge missing test-only badge demo rows into an in-memory visit list.
 * Never writes to Supabase — production builds get an empty merge (gate off).
 */
export function mergeK9TestSeedVisits(visits: Visit[]): Visit[] {
  if (
    import.meta.env.PROD ||
    import.meta.env.MODE === 'production' ||
    k9BadgeDemoRequestedVisits.length === 0
  ) {
    return visits
  }
  if (
    !(
      import.meta.env.DEV === true ||
      import.meta.env.VITE_K9_TEST_SEED === 'true'
    )
  ) {
    return visits
  }
  const ids = new Set(visits.map((v) => v.id))
  const missing = k9BadgeDemoRequestedVisits.filter((v) => !ids.has(v.id))
  return missing.length === 0 ? visits : [...visits, ...missing]
}
