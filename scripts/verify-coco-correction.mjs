/**
 * Asserts Mali is gone and pet-sit hh-coco displays as Coco (Coconut).
 * Occasional hh-coco-walk stays a separate id.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg)
    process.exit(1)
  }
  console.log('OK:', msg)
}

const directorySrc = readFileSync(join(root, 'src/data/directory.ts'), 'utf8')
const walkSrc = readFileSync(join(root, 'src/lib/walkWindows.ts'), 'utf8')
const appSrc = readFileSync(join(root, 'src/App.tsx'), 'utf8')
const migrateSrc = readFileSync(
  join(root, 'scripts/migrate-mali-coco.mjs'),
  'utf8',
)

assert(/id:\s*'hh-coco'[\s\S]*?name:\s*'Coco'/.test(directorySrc), 'hh-coco name Coco')
assert(
  /pets:\s*\[\s*\{\s*id:\s*'pet-coco',\s*name:\s*'Coconut',\s*nickname:\s*'Coco'\s*\}\s*\]/.test(
    directorySrc,
  ),
  'pet Coconut nickname Coco',
)
assert(!/ownerName:\s*'Mali'/.test(directorySrc), 'no Mali ownerName')
assert(!/contactName:\s*'Mali'/.test(directorySrc), 'no Mali contactName')
assert(!/nickname:\s*'Cocoa'/.test(directorySrc), 'no Cocoa nickname')
assert(walkSrc.includes("COCO_SIT_ID = 'hh-coco'"), 'COCO_SIT_ID constant')
assert(!walkSrc.includes('MALI_COCONUT_ID'), 'MALI_COCONUT_ID removed')
assert(walkSrc.includes("COCO_OCCASIONAL_ID = 'hh-coco-walk'"), 'occasional id intact')
assert(appSrc.includes('needsCocoIdentityFix'), 'boot-time Mali→Coco fix')
assert(migrateSrc.includes("name: 'Coco'"), 'migrate upserts Coco')
assert(!migrateSrc.includes("name: 'Mali'"), 'migrate no longer writes Mali')

console.log('\nAll Coco correction checks passed.')
