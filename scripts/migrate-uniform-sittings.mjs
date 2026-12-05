/**
 * One-shot: replace live Coco/Frank/Nico/Amy household + visit payloads
 * with uniform pet_sit stretch rows (do not leave Coco as three walks).
 *
 * Usage: node --env-file=.env.local scripts/migrate-uniform-sittings.mjs
 */
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')

// Load compiled-free data by evaluating TS via dynamic import of built paths —
// fall back to reading seed from a small inline mirror of the sit households.
const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
  process.exit(1)
}

const supabase = createClient(url, key)

const SIT_HOUSEHOLDS = [
  {
    id: 'hh-coco',
    name: 'Coco',
    pets: [{ id: 'pet-coco', name: 'Coconut', nickname: 'Coco' }],
    ownerName: '',
    contactName: 'Coco',
    address: {
      line1: '15970 Eagle Feather Dr',
      city: 'Woodbridge',
      state: 'VA',
      postalCode: '22191',
      lat: 38.605233,
      lng: -77.30291079999999,
      verifiedBy: 'Chase',
    },
    classification: 'core',
    customDurationMin: 30,
    typicalPrice: 25,
    defaultService: 'pet_sit',
    handlerRestrictions: [],
    recurringSlots: ['morning', 'afternoon', 'evening'],
    notes:
      'Coco (full name Coconut) · one dog. Pet sit stretch: morning, afternoon, evening; add a 4th (late) as needed.',
  },
  {
    id: 'hh-nico',
    name: 'Nico / Evie / Rocky',
    pets: [
      { id: 'pet-nico', name: 'Nico' },
      { id: 'pet-evie', name: 'Evie' },
      { id: 'pet-rocky', name: 'Rocky' },
    ],
    ownerName: '',
    contactName: 'Nico / Evie / Rocky',
    address: {
      line1: 'TBD',
      city: 'Legacy Heights',
      lat: 40.7202,
      lng: -74.0088,
      verifiedBy: 'Chase',
    },
    classification: 'flexible',
    customDurationMin: 30,
    typicalPrice: 47,
    defaultService: 'pet_sit',
    handlerRestrictions: [],
    recurringSlots: ['morning', 'afternoon', 'evening'],
    notes: 'Pet sit · 3 visits/day for Nico, Evie, and Rocky',
  },
  {
    id: 'hh-amy',
    name: "Amy's crew",
    pets: [{ id: 'pet-amy-crew', name: "Amy's crew" }],
    ownerName: '',
    contactName: 'Amy',
    address: {
      line1: 'TBD',
      city: 'Legacy Heights',
      lat: 40.717,
      lng: -74.015,
    },
    classification: 'occasional',
    customDurationMin: 480,
    typicalPrice: 75,
    defaultService: 'pet_sit',
    handlerRestrictions: [],
    sitStyle: 'day_stay',
    notes:
      'All-day pet sit stay · Christina on site 12 midday–8 PM (~8 hours). Overlap is warn-only.',
  },
  {
    id: 'hh-frank',
    name: 'Frank',
    pets: [{ id: 'pet-frank', name: 'Frank' }],
    ownerName: '',
    contactName: 'Frank',
    address: {
      line1: 'TBD',
      city: 'Legacy Heights',
      lat: 40.708,
      lng: -74.016,
      verifiedBy: 'Christina',
    },
    classification: 'flexible',
    customDurationMin: 30,
    typicalPrice: 28,
    defaultService: 'pet_sit',
    handlerRestrictions: [],
    recurringSlots: ['morning', 'afternoon', 'evening'],
    notes: 'Pet sit · 3 visits/day (morning, afternoon, evening)',
  },
]

const TARGET_IDS = new Set(SIT_HOUSEHOLDS.map((h) => h.id))

function visitRow(v) {
  return {
    id: v.id,
    week_number: v.weekNumber,
    day: v.day,
    payload: v,
    updated_at: new Date().toISOString(),
  }
}

function mkVisit({ day, householdId, i, timeWindow, price, seriesId, extra }) {
  return {
    id: `w47-${day}-${householdId}-${i}`,
    weekNumber: 47,
    householdId,
    day,
    timeWindow,
    price,
    durationMin: householdId === 'hh-amy' ? 480 : 30,
    serviceType: 'pet_sit',
    status: 'confirmed',
    claimedBy: [],
    seriesId,
    ...extra,
  }
}

/** Uniform sat/sun stretch for sit clients (replaces old walk/crew rows). */
function buildSitVisits() {
  const out = []
  for (const day of ['sat', 'sun']) {
    let i = 0
    const slots = ['morning', 'afternoon', 'evening']
    for (const hh of ['hh-coco', 'hh-frank', 'hh-nico']) {
      const seriesId = `sit-${hh.replace('hh-', '')}-w47-${day}`
      const price = hh === 'hh-coco' ? 25 : hh === 'hh-frank' ? 28 : 47
      for (const timeWindow of slots) {
        out.push(
          mkVisit({
            day,
            householdId: hh,
            i: i++,
            timeWindow,
            price,
            seriesId,
          }),
        )
      }
    }
    if (day === 'sat') {
      out.push(
        mkVisit({
          day,
          householdId: 'hh-amy',
          i: i++,
          timeWindow: 'afternoon',
          price: 75,
          seriesId: 'sit-amy-w47-sat',
          extra: {
            hardTime: '12–8',
            durationMin: 480,
            notes: 'All-day stay · 12 midday–8 PM',
          },
        }),
      )
    }
  }
  return out
}

async function main() {
  console.log('Fetching live visits…')
  const { data: visitRows, error: vErr } = await supabase
    .from('visits')
    .select('id, week_number, day, payload')
  if (vErr) throw vErr

  const existing = visitRows ?? []
  const toDelete = existing.filter((r) => TARGET_IDS.has(r.payload?.householdId))
  const keep = existing.filter((r) => !TARGET_IDS.has(r.payload?.householdId))

  console.log(
    `Live visits: ${existing.length}; sit-related to replace: ${toDelete.length}; keep: ${keep.length}`,
  )

  // Upsert households
  for (const h of SIT_HOUSEHOLDS) {
    const { error } = await supabase.from('households').upsert({
      id: h.id,
      payload: h,
      updated_at: new Date().toISOString(),
    })
    if (error) throw error
    console.log(`Upserted household ${h.id}`)
  }

  // Delete old sit-client visits
  if (toDelete.length) {
    const ids = toDelete.map((r) => r.id)
    const chunk = 50
    for (let i = 0; i < ids.length; i += chunk) {
      const slice = ids.slice(i, i + chunk)
      const { error } = await supabase.from('visits').delete().in('id', slice)
      if (error) throw error
    }
    console.log(`Deleted ${ids.length} old sit-client visit rows`)
  }

  const nextVisits = buildSitVisits()
  const { error: upErr } = await supabase
    .from('visits')
    .upsert(nextVisits.map(visitRow))
  if (upErr) throw upErr
  console.log(`Upserted ${nextVisits.length} uniform pet_sit visits`)

  // Verify Coco is pet_sit, not walk
  const { data: coco, error: cErr } = await supabase
    .from('visits')
    .select('id, payload')
    .contains('payload', { householdId: 'hh-coco' })
  if (cErr) {
    // fallback filter client-side
    const { data: all } = await supabase.from('visits').select('id, payload')
    const cocoRows = (all ?? []).filter((r) => r.payload?.householdId === 'hh-coco')
    const walks = cocoRows.filter((r) => r.payload?.serviceType === 'walk')
    console.log(
      `Verify Coco: ${cocoRows.length} rows, walk leftovers: ${walks.length}`,
    )
    if (walks.length) process.exit(2)
  } else {
    const walks = (coco ?? []).filter((r) => r.payload?.serviceType === 'walk')
    console.log(
      `Verify Coco: ${(coco ?? []).length} rows, walk leftovers: ${walks.length}`,
    )
    if (walks.length) process.exit(2)
  }

  console.log('Migrate OK')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
