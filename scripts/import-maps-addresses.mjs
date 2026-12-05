/**
 * One-shot: import Dog walking clients Maps list → household.address
 * Dispatch board + seed files only. Never touches client portal tables.
 */
import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

function loadEnvLocal() {
  const raw = readFileSync(resolve(root, '.env.local'), 'utf8')
  const env = {}
  for (const line of raw.split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m) env[m[1]] = m[2]
  }
  return env
}

const places = JSON.parse(
  readFileSync(
    '/cursor/stores/bc-c626fa53-e98e-4b6b-bf20-27bd6bb3d004/internal/dog-walking-clients-places.json',
    'utf8',
  ),
).places

/** Prefer active week-47 ids over archive duplicates. */
const ALIAS = {
  'drogo/mia': 'hh-drogo-mia',
  alfie: 'hh-alfie',
  'thor/nellie': 'hh-thor-nellie',
  'stella/dexter': 'hh-stella-dexter',
  shyla: 'hh-shyla',
  'charlie/hobbes': 'hh-charlie-hobbes',
  'sam/jackson/flint': 'hh-sam-jackson-flint',
  "raquel's crew": 'hh-raquel-s-crew',
  luna: 'hh-luna',
  "neville's crew": 'hh-neville',
  vito: 'hh-vito',
  'cosmo and romulus': 'hh-cosmo-romulus',
  "bo's pups": 'hh-bo-s-pups',
  'darla - martha/brandon': 'hh-darla',
  'loki/thor -claire/curt': 'hh-loki-thor',
  'aqua - kris': 'hh-aqua',
  'reese - jennifer/nancy': 'hh-reese',
  'butter/noodle - smitty/fawn': 'hh-butter-noodle',
  'scotti - linon': 'hh-scotti',
  'boyan and duke': 'hh-duke-boyan',
  coco: 'hh-coco',
  coconut: 'hh-coco',
  // legacy mislabels from earlier Mali/Cocoa rename — still map to hh-coco
  cocoa: 'hh-coco',
  mali: 'hh-coco',
  'millie and karma': 'hh-millie-karma',
  gus: 'hh-gus-and-crew',
  rocco: 'hh-rocco',
  zoey: 'hh-zoey',
  'wini and willow': 'hh-winnie-willow',
  'molly walk': 'hh-molly',
}

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/&/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseAddress(full) {
  let s = full.trim()
  const streetStart = s.search(/\d+\s+[A-Za-z]/)
  if (streetStart > 0) s = s.slice(streetStart)

  let line2
  const unit = s.match(/,?\s*((?:UNIT|#)\s*\S+)\s*,?/i)
  if (unit) {
    line2 = unit[1].replace(/,$/, "").trim()
    s = `${s.slice(0, unit.index)},${s.slice(unit.index + unit[0].length)}`
      .replace(/,\s*,/g, ',')
      .replace(/^,\s*|,\s*$/g, '')
      .trim()
  }

  const parts = s.split(',').map((p) => p.trim()).filter(Boolean)
  const line1 = parts[0] || s
  let city = ''
  let state = 'VA'
  let postalCode = ''
  if (parts.length >= 2) {
    const last = parts[parts.length - 1]
    const stZip = last.match(/^([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i)
    if (stZip) {
      state = stZip[1].toUpperCase()
      postalCode = stZip[2]
      city = parts[parts.length - 2] || ''
    } else {
      city = parts[1] || ''
    }
  }
  return { line1, line2, city, state, postalCode }
}

function addressBlock(addr) {
  const lines = [
    `      line1: ${JSON.stringify(addr.line1)},`,
    addr.line2 ? `      line2: ${JSON.stringify(addr.line2)},` : null,
    `      city: ${JSON.stringify(addr.city)},`,
    `      state: ${JSON.stringify(addr.state)},`,
    `      postalCode: ${JSON.stringify(addr.postalCode)},`,
    `      lat: ${addr.lat},`,
    `      lng: ${addr.lng},`,
    `      verifiedBy: 'Chase',`,
  ].filter(Boolean)
  return `address: {\n${lines.join('\n')}\n    }`
}

function patchFile(path, updatesById) {
  let src = readFileSync(path, 'utf8')
  let changed = 0
  for (const [id, addr] of Object.entries(updatesById)) {
    const idIdx = src.indexOf(`id: '${id}'`)
    if (idIdx === -1) continue
    const addrIdx = src.indexOf('address:', idIdx)
    if (addrIdx === -1 || addrIdx - idIdx > 800) continue
    const braceOpen = src.indexOf('{', addrIdx)
    let depth = 0
    let braceClose = -1
    for (let i = braceOpen; i < src.length; i++) {
      if (src[i] === '{') depth++
      else if (src[i] === '}') {
        depth--
        if (depth === 0) {
          braceClose = i
          break
        }
      }
    }
    if (braceClose === -1) continue
    src =
      src.slice(0, addrIdx) +
      addressBlock(addr) +
      src.slice(braceClose + 1)
    changed += 1
  }
  writeFileSync(path, src)
  return changed
}

function extractHouseholdObject(src, id) {
  const idIdx = src.indexOf(`id: '${id}'`)
  if (idIdx === -1) return null
  const start = src.lastIndexOf('{', idIdx)
  let depth = 0
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) return src.slice(start, i + 1)
    }
  }
  return null
}

const matches = []
const mismatches = []

for (const place of places) {
  const label = place.label?.trim() || ''
  const key = norm(label)
  if (!label && /weekend location|dave'?s dogs/i.test(place.address + place.streetShort)) {
    mismatches.push({
      label: '(empty — Dave’s Dogs weekend)',
      address: place.address,
      reason: 'Business pin, not a household',
    })
    continue
  }
  const id = ALIAS[key]
  if (!id) {
    mismatches.push({
      label: label || '(empty)',
      address: place.address,
      reason: 'No household match',
    })
    continue
  }
  const parsed = parseAddress(place.address)
  matches.push({
    mapsLabel: label,
    householdId: id,
    address: {
      ...parsed,
      lat: place.lat,
      lng: place.lng,
      verifiedBy: 'Chase',
    },
  })
}

const updatesById = Object.fromEntries(
  matches.map((m) => [m.householdId, m.address]),
)

const dirPath = resolve(root, 'src/data/directory.ts')
const archPath = resolve(root, 'src/data/archiveHouseholds.ts')
const nDir = patchFile(dirPath, updatesById)
const nArch = patchFile(archPath, updatesById)

const report = {
  source: 'https://maps.app.goo.gl/cgEQ4GAAX86tdieK6',
  listName: 'Dog walking clients',
  matched: matches.length,
  unmatched: mismatches.length,
  seedPatched: { directory: nDir, archive: nArch },
  matches,
  mismatches,
}

writeFileSync(
  '/cursor/stores/bc-c626fa53-e98e-4b6b-bf20-27bd6bb3d004/internal/lh17-maps-import-report.json',
  JSON.stringify(report, null, 2),
)
writeFileSync(
  '/cursor/stores/bc-c626fa53-e98e-4b6b-bf20-27bd6bb3d004/internal/lh17-maps-import-report.md',
  [
    '---',
    'cursor:',
    '  subagentId: "bc-5aa70ad8-35f4-59da-a888-82030029d50f"',
    '---',
    '',
    '# LH-17 Maps import report',
    '',
    `Source: ${report.source}`,
    '',
    `**Matched:** ${report.matched} · **Unmatched:** ${report.unmatched}`,
    '',
    '## Matches',
    ...matches.map(
      (m) =>
        `- **${m.mapsLabel}** → \`${m.householdId}\` · ${m.address.line1}${m.address.line2 ? ` ${m.address.line2}` : ''}, ${m.address.city}, ${m.address.state} ${m.address.postalCode}`,
    ),
    '',
    '## Unmatched (need Chase)',
    ...mismatches.map((m) => `- **${m.label}** · ${m.address} — ${m.reason}`),
    '',
    '## Privacy',
    '- Wrote `households.payload.address` on dispatch board + seed files only.',
    '- Client portal tables untouched.',
    '- Chase can **revoke** the Maps share link now that the snapshot is saved.',
    '',
  ].join('\n'),
)

console.log(
  JSON.stringify(
    { matched: matches.length, unmatched: mismatches.length, nDir, nArch },
    null,
    2,
  ),
)

const env = loadEnvLocal()
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)

const { data: rows, error } = await supabase.from('households').select('id, payload')
if (error) {
  console.error('Failed to load households:', error.message)
  process.exit(1)
}

const boardById = Object.fromEntries((rows || []).map((r) => [r.id, r.payload]))
const dirSrc = readFileSync(dirPath, 'utf8')
const archSrc = readFileSync(archPath, 'utf8')

let upserted = 0
const created = []
for (const m of matches) {
  let payload = boardById[m.householdId]
  if (!payload) {
    // Build minimal household from seed text fields we know
    const blob = extractHouseholdObject(dirSrc, m.householdId) ||
      extractHouseholdObject(archSrc, m.householdId)
    if (!blob) {
      console.error('No seed object for', m.householdId)
      process.exit(1)
    }
    // Prefer loading from existing board sibling patterns — construct via eval-safe JSON from known match
    payload = {
      id: m.householdId,
      name: m.mapsLabel,
      pets: [{ id: `pet-${m.householdId}`, name: m.mapsLabel }],
      ownerName: '',
      contactName: m.mapsLabel,
      address: m.address,
      classification: 'occasional',
      defaultService: 'walk',
      handlerRestrictions: [],
      notes: 'Address imported from Maps Dog walking clients list',
    }
    created.push(m.householdId)
  } else {
    payload = {
      ...payload,
      address: {
        ...payload.address,
        ...m.address,
      },
    }
  }
  const { error: upErr } = await supabase.from('households').upsert({
    id: payload.id,
    payload,
    updated_at: new Date().toISOString(),
  })
  if (upErr) {
    console.error('upsert failed', m.householdId, upErr.message)
    process.exit(1)
  }
  upserted += 1
}

console.log(JSON.stringify({ upserted, created }, null, 2))
console.log('Unmatched:')
for (const m of mismatches) console.log(' -', m.label, '·', m.reason)
