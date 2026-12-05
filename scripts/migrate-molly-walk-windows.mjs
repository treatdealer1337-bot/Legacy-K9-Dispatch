/**
 * One-shot: upsert Molly walkWindows + Week 48 hard walks, plus occasional
 * Coco (hh-coco-walk, ≠ pet-sit hh-coco) with a Monday paired sample day.
 *
 * Usage: node --env-file=.env.local scripts/migrate-molly-walk-windows.mjs
 */
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
  process.exit(1)
}

const supabase = createClient(url, key)

const MOLLY_WALK_WINDOWS = {
  morning: { start: '8:00 AM', end: '9:00 AM', hard: true },
  afternoon: { start: '2:00 PM', end: '4:00 PM', hard: true },
  evening: { start: '8:00 PM', end: '9:00 PM', hard: true },
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const SLOTS = ['morning', 'afternoon', 'evening']
const WEEK = 48

function formatHard(slot) {
  const w = MOLLY_WALK_WINDOWS[slot]
  return `${w.start}–${w.end}`
}

async function main() {
  const { data: row, error: getErr } = await supabase
    .from('households')
    .select('id, payload')
    .eq('id', 'hh-molly')
    .maybeSingle()
  if (getErr) throw getErr
  if (!row?.payload) {
    console.error('hh-molly not found in remote households')
    process.exit(1)
  }

  const payload = {
    ...row.payload,
    recurringSlots: ['morning', 'afternoon', 'evening'],
    walkWindows: MOLLY_WALK_WINDOWS,
    notes:
      'Three hard daily walk windows: Morning 8:00–9:00 AM, Afternoon 2:00–4:00 PM, Evening 8:00–9:00 PM.',
  }

  const { error: hhErr } = await supabase.from('households').upsert({
    id: 'hh-molly',
    payload,
    updated_at: new Date().toISOString(),
  })
  if (hhErr) throw hhErr
  console.log('Upserted hh-molly walkWindows (hard morning/afternoon/evening)')

  const coco = {
    id: 'hh-coco-walk',
    name: 'Coco',
    pets: [{ id: 'pet-coco-walk', name: 'Coco' }],
    ownerName: '',
    contactName: 'Coco',
    address: { line1: 'TBD', city: 'Woodbridge', state: 'VA' },
    classification: 'occasional',
    customDurationMin: 30,
    typicalPrice: 20,
    defaultService: 'walk',
    handlerRestrictions: [],
    recurringSlots: ['morning', 'afternoon', 'evening'],
    walkWindows: MOLLY_WALK_WINDOWS,
    routePairWithHouseholdId: 'hh-molly',
    notes:
      'Occasional — three walks/day when booked, paired with Molly (same hard windows). Not pet-sit Coco (hh-coco / Eagle Feather). Address TBD.',
  }
  const { error: cocoErr } = await supabase.from('households').upsert({
    id: coco.id,
    payload: coco,
    updated_at: new Date().toISOString(),
  })
  if (cocoErr) throw cocoErr
  console.log('Upserted hh-coco-walk (occasional Coco ≠ pet-sit hh-coco)')

  const visits = []
  for (const day of DAYS) {
    for (const slot of SLOTS) {
      const id = `w${WEEK}-${day}-hh-molly-${slot}`
      const visit = {
        id,
        weekNumber: WEEK,
        householdId: 'hh-molly',
        day,
        timeWindow: slot,
        hardTime: formatHard(slot),
        durationMin: payload.customDurationMin ?? 20,
        price: payload.typicalPrice ?? 20,
        serviceType: payload.defaultService ?? 'short_visit',
        status: 'confirmed',
        claimedBy: [],
        notes: `Hard window ${formatHard(slot)}`,
      }
      visits.push({
        id,
        week_number: WEEK,
        day,
        payload: visit,
        updated_at: new Date().toISOString(),
      })
    }
  }

  // Sample booked Monday for occasional Coco (paired bands)
  for (const slot of SLOTS) {
    const id = `w${WEEK}-mon-hh-coco-walk-${slot}`
    const visit = {
      id,
      weekNumber: WEEK,
      householdId: 'hh-coco-walk',
      day: 'mon',
      timeWindow: slot,
      hardTime: formatHard(slot),
      durationMin: 30,
      price: 20,
      serviceType: 'walk',
      status: 'confirmed',
      claimedBy: [],
      notes: `Paired with Molly · ${slot} · ${formatHard(slot)}`,
    }
    visits.push({
      id,
      week_number: WEEK,
      day: 'mon',
      payload: visit,
      updated_at: new Date().toISOString(),
    })
  }

  const { error: vErr } = await supabase.from('visits').upsert(visits)
  if (vErr) throw vErr
  console.log(
    `Upserted ${visits.length} Week ${WEEK} visits (Molly 21 + Coco Mon 3)`,
  )

  const { data: check, error: cErr } = await supabase
    .from('visits')
    .select('id, payload')
    .eq('week_number', WEEK)
  if (cErr) throw cErr
  const molly = (check ?? []).filter((r) =>
    r.id.startsWith(`w${WEEK}-`) && r.payload?.householdId === 'hh-molly',
  )
  const cocoRows = (check ?? []).filter(
    (r) => r.payload?.householdId === 'hh-coco-walk',
  )
  const mali = await supabase
    .from('households')
    .select('id, payload')
    .eq('id', 'hh-coco')
    .maybeSingle()
  console.log(
    `Verify: Molly W${WEEK}=${molly.length}, Coco-walk=${cocoRows.length}, pet-sit hh-coco name=${mali.data?.payload?.name ?? 'missing'}`,
  )
  for (const slot of SLOTS) {
    const sample = molly.find((r) => r.payload?.timeWindow === slot)
    console.log(' Molly', slot, sample?.payload?.hardTime ?? 'MISSING')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
