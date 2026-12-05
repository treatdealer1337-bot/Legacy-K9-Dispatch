/**
 * Correction: remove mistaken Mali / Cocoa labels on hh-coco.
 * Display Coco (short); full pet name Coconut; nickname Coco.
 * Keeps visit id hh-coco. Distinct from occasional hh-coco-walk.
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

const COCO = {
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
}

async function main() {
  const { error: hhErr } = await supabase.from('households').upsert({
    id: COCO.id,
    payload: COCO,
    updated_at: new Date().toISOString(),
  })
  if (hhErr) throw hhErr
  console.log('Upserted household hh-coco as Coco (Coconut) — Mali removed')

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

  const sat = (visits ?? []).filter(
    (r) => r.day === 'sat' && r.payload?.status !== 'canceled',
  )
  const chaseSat = sat.filter((r) =>
    (r.payload?.claimedBy ?? []).includes('Chase'),
  )
  const byHh = {}
  for (const r of chaseSat) {
    const id = r.payload?.householdId ?? '?'
    byHh[id] = (byHh[id] ?? 0) + 1
  }
  console.log('Chase Sat claimed by household:', byHh)
  for (const r of chaseSat) {
    console.log(
      ' ',
      r.id,
      r.payload?.householdId,
      r.payload?.timeWindow,
      r.payload?.serviceType ?? 'walk',
    )
  }

  const name = coco?.payload?.name
  const nick = pets[0]?.nickname
  if (name !== 'Coco' || nick !== 'Coco' || coco?.payload?.ownerName === 'Mali') {
    console.error('FAIL: Mali/Cocoa still present on hh-coco')
    process.exit(1)
  }
  console.log('OK: display Coco, nickname Coco, no Mali')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
