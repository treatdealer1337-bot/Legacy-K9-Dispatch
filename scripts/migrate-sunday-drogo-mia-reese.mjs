/**
 * Add Sunday Dec 6 2026 walks that came through outside the portal:
 * - Drogo / Mia · 9:00 AM (household hh-drogo-mia)
 * - Reese · evening TBD (household hh-reese)
 *
 * Portal check (staff PIN): no matching portal_bookings / sitting intakes
 * for these clients dated 2026-12-06 — seed + live visit rows only.
 *
 * Usage: node --env-file=.env.local scripts/migrate-sunday-drogo-mia-reese.mjs
 */
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
  process.exit(1)
}

const supabase = createClient(url, key)

/** Match seed.ts `rows('sun', …)` indices after Sunday append. */
const VISITS = [
  {
    id: 'w47-sun-hh-drogo-mia-13',
    week_number: 47,
    day: 'sun',
    payload: {
      id: 'w47-sun-hh-drogo-mia-13',
      weekNumber: 47,
      householdId: 'hh-drogo-mia',
      day: 'sun',
      timeWindow: 'morning',
      hardTime: '9:00 AM',
      price: 35,
      durationMin: 30,
      serviceType: 'walk',
      status: 'confirmed',
      claimedBy: [],
      notes: 'Walk · Drogo + Mia · confirmed for Sunday Dec 6',
    },
  },
  {
    id: 'w47-sun-hh-reese-14',
    week_number: 47,
    day: 'sun',
    payload: {
      id: 'w47-sun-hh-reese-14',
      weekNumber: 47,
      householdId: 'hh-reese',
      day: 'sun',
      timeWindow: 'evening',
      hardTime: 'TBD',
      price: 25,
      durationMin: 30,
      serviceType: 'walk',
      status: 'confirmed',
      claimedBy: [],
      notes: 'Evening walk · exact time TBD (Chase to confirm)',
    },
  },
]

async function main() {
  const { error } = await supabase.from('visits').upsert(
    VISITS.map((v) => ({
      ...v,
      updated_at: new Date().toISOString(),
    })),
  )
  if (error) throw error
  console.log('Upserted', VISITS.map((v) => v.id).join(', '))

  const { data, error: readErr } = await supabase
    .from('visits')
    .select('id, day, week_number, payload')
    .in(
      'id',
      VISITS.map((v) => v.id),
    )
  if (readErr) throw readErr

  for (const row of data ?? []) {
    const p = row.payload ?? {}
    console.log(
      'OK',
      row.id,
      p.householdId,
      p.timeWindow,
      p.hardTime,
      p.status,
      p.notes,
    )
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
