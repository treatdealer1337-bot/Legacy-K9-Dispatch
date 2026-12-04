import fs from 'fs'

let s = fs.readFileSync('src/data/directory.ts', 'utf8')

if (!s.includes('ownerName:')) {
  s = s.replace(
    /(\n    pets: \[[\s\S]*?\],)\n    contactName:/g,
    '$1\n    ownerName: \'\',\n    contactName:',
  )
}

if (!s.includes("notes: ''") && !s.includes('notes: ""')) {
  s = s.replace(
    /(handlerRestrictions: \[\],)\n(    recurringSlots: \[[^\]]+\],\n)?  \},/g,
    (match, handlers, recurring) =>
      `${handlers}\n${recurring || ''}    notes: '',\n  },`,
  )
}

if (!s.includes('archiveHouseholds')) {
  s = s.replace(
    "import type { Household } from '../types'\n\n/** Master client directory",
    "import type { Household } from '../types'\nimport { archiveHouseholds } from './archiveHouseholds'\n\n/** Master client directory",
  )
  s = s.replace(
    /export const directory: Household\[\] = \[/,
    'const week47Households: Household[] = [',
  )
  if (!s.trimEnd().endsWith(']')) {
    // no-op
  }
  s = `${s.trimEnd()}\n\nexport const directory: Household[] = [...week47Households, ...archiveHouseholds]\n`
}

fs.writeFileSync('src/data/directory.ts', s)
console.log('ok', s.includes('ownerName'), s.includes('archiveHouseholds'))
