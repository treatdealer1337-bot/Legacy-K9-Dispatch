import fs from 'fs'

const raw = fs
  .readFileSync('src/data/archive-names.txt', 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean)

const skip =
  /MG$|meeting|Car crash|Haircut|check up|ends at|starts |Frank let out|let out at|pick up|drop off|key pick/i

const known = new Set([
  'molly',
  'milo / marley',
  'scotti',
  'winnie / willow',
  'wini / willow',
  'win / willow',
  'winill / willow',
  'shyla',
  'alfie',
  'rocco',
  'drogo / mia',
  'drogo',
  "neville's crew",
  'neville’s crew',
  'zoey',
  'coco',
  'reese',
  'nico / evee / rohkee',
  "amy's crew",
  'amy’s crew',
  'frank',
  'abby',
  'macy',
])

function norm(n) {
  return n
    .replace(/\s+MG$/i, '')
    .replace(/Wini\s*\/\s*Willow|Win\s*\/\s*Willow|Winill\s*\/\s*Willow/i, 'Winnie / Willow')
    .replace(/\s+/g, ' ')
    .trim()
}

function slug(n) {
  return n
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const seen = new Set()
const entries = []

for (const line of raw) {
  if (skip.test(line)) continue
  const name = norm(line)
  if (!name || name.length > 50) continue
  const key = name.toLowerCase()
  if (known.has(key) || seen.has(key)) continue
  seen.add(key)
  const id = slug(name)
  if (!id) continue
  const pets = name
    .split(/\s*\/\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  const petObjs = (pets.length ? pets : [name]).map((p) => ({
    id: `pet-${slug(`${id}-${p}`)}`,
    name: p,
  }))
  entries.push({ id: `hh-${id}`, name, pets: petObjs })
}

entries.sort((a, b) => a.name.localeCompare(b.name))

const body = entries
  .map((e) => {
    const pets = e.pets
      .map((p) => `{ id: '${p.id}', name: ${JSON.stringify(p.name)} }`)
      .join(', ')
    return `  {
    id: '${e.id}',
    name: ${JSON.stringify(e.name)},
    pets: [${pets}],
    ownerName: '',
    contactName: '',
    address: { line1: '', city: '', state: '', postalCode: '' },
    notes: '',
    classification: 'occasional',
    defaultService: 'walk',
    handlerRestrictions: [],
  }`
  })
  .join(',\n')

const file = `import type { Household } from '../types'

/** Extra clients mined from Week25–47 archive (shell records) */
export const archiveHouseholds: Household[] = [
${body}
]
`

fs.writeFileSync('src/data/archiveHouseholds.ts', file)
console.log('wrote', entries.length)
