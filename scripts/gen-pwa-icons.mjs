import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const svgPath = join(root, 'public', 'favicon.svg')
const outDir = join(root, 'public', 'icons')
mkdirSync(outDir, { recursive: true })

async function writePng(size, file) {
  await sharp(svgPath)
    .resize(size, size)
    .png()
    .toFile(join(outDir, file))
  console.log(`wrote icons/${file} (${size}x${size})`)
}

await writePng(192, 'icon-192.png')
await writePng(512, 'icon-512.png')
await writePng(180, 'apple-touch-icon.png')
