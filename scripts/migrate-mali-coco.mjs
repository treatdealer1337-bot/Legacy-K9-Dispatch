/**
 * One-shot: rename hh-coco → Mali / Coconut (Cocoa), delete duplicate
 * Saturday Molly morning that inflated Chase’s personal schedule to a false 7.
 *
 * Usage: node --env-file=.env.local scripts/migrate-mali-coco.mjs
 */
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
  process.exit(1)
}

const supabase = createClient(url, key)

const MALI = {
  id: 'hh-coco',
  name: 'Mali',
  pets: [{ id: 'pet-coco', name: 'Coconut', nickname: 'Cocoa' }],
  ownerName: 'Mali',
  contactName: 'Mali',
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
    'Coconut (Cocoa) · one dog. Pet sit stretch: morning, afternoon, evening; add a 4th (late) as needed.',
}

/** Duplicate Molly Saturday morning (seed index 2); keep w47-sat-hh-molly-0. */
const DUP_MOLLY_SAT_MORNING = 'w47-sat-hh-molly-2'

async function main() {
  const { error: hhErr } = await supabase.from('households').upsert({
    id: MALI.id,
    payload: MALI,
    updated_at: new Date().toISOString(),
  })
  if (hhErr) throw hhErr
  console.log('Upserted household hh-coco as Mali / Coconut (Cocoa)')

  const { data: existing, error: getErr } = await supabase
    .from('visits')
    .select('id, payload')
    .eq('id', DUP_MOLLY_SAT_MORNING)
  if (getErr) throw getErr

  if (existing?.length) {
    const { error: delErr } = await supabase
      .from('visits')
      .delete()
      .eq('id', DUP_MOLLY_SAT_MORNING)
    if (delErr) throw delErr
    console.log(`Deleted duplicate visit ${DUP_MOLLY_SAT_MORNING}`)
  } else {
    console.log(`No live row ${DUP_MOLLY_SAT_MORNING} (already clean)`)
  }

  const { data: coco, error: cErr } = await supabase
    .from('households')
    .select('id, payload')
    .eq('id', 'hh-coco')
    .maybeSingle()
  if (cErr) throw cErr
  const pets = coco?.payload?.pets ?? []
  console.log('Verify household:', coco?.payload?.name, pets)

  const { data: visits, error: vErr } = await supabase
    .from('visits')
    .select('id, day, payload')
  if (vErr) throw vErr
  const maliVisits = (visits ?? []).filter(
    (r) => r.payload?.householdId === 'hh-coco',
  )
  const mollySat = (visits ?? []).filter(
    (r) =>
      r.day === 'sat' &&
      r.payload?.householdId === 'hh-molly' &&
      r.payload?.status !== 'canceled',
  )
  console.log(
    `Verify: Mali/Coconut visits=${maliVisits.length}; Molly sat active=${mollySat.length}`,
  )
  for (const r of mollySat) {
    console.log('  molly sat', r.id, r.payload?.timeWindow)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
