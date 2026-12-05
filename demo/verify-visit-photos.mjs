/**
 * LH-19 / LH-31 / LH-41 smoke: claim → Export day → Take photo + multi
 * Choose from gallery → local IndexedDB gallery (no portal auth / no
 * immediate Arami upload). Requires Vite at VERIFY_BASE (default
 * http://127.0.0.1:5173).
 */
import { writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const base = process.env.VERIFY_BASE || 'http://127.0.0.1:5173'

/** Distinct 1×1 PNGs so gallery URL dedupe keeps each capture. */
const PROBE_PNGS = {
  'probe-photo.png':
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'probe-photo-2.png':
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'probe-photo-3.png':
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8hQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
}

function tinyPngPath(name = 'probe-photo.png') {
  const tmp = join(root, 'demo', name)
  const b64 = PROBE_PNGS[name] || PROBE_PNGS['probe-photo.png']
  writeFileSync(tmp, Buffer.from(b64, 'base64'))
  return tmp
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const errors = []
  const storageUploads = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('request', (req) => {
    const url = req.url()
    if (
      req.method() === 'POST' &&
      (/\/storage\/v1\/object\/(visit-photos|pet-photos)\//i.test(url) ||
        /register_pet_photo/i.test(url))
    ) {
      storageUploads.push(url)
    }
  })

  await page.goto(base, { waitUntil: 'networkidle', timeout: 90000 })

  // Calendar is default; grab first available Chase button on a confirmed card
  await page.getByRole('button', { name: 'Calendar' }).click().catch(() => {})
  await page.waitForTimeout(800)

  // Prefer Fri (seed-heavy), then scan Grab buttons for Chase
  const fri = page.getByRole('button', { name: 'Fri', exact: true })
  if (await fri.count()) await fri.click()
  await page.waitForTimeout(500)

  const grabChase = page.getByRole('button', { name: 'Grab', exact: true }).first()
  if (await grabChase.count()) {
    await grabChase.click()
    await page.waitForTimeout(400)
  } else {
    // Already claimed — toggle Chase partner chip if present
    const chaseChip = page.locator('button.claim-btn').filter({ hasText: 'Chase' }).first()
    if (await chaseChip.count()) await chaseChip.click()
  }

  await page.getByRole('button', { name: 'My schedule' }).click()
  await page.getByRole('button', { name: 'Chase', exact: true }).click()
  await page.waitForTimeout(600)

  // Match day tabs until Export day enables
  for (const day of ['Fri', 'Thu', 'Wed', 'Tue', 'Mon', 'Sat', 'Sun']) {
    const tab = page.getByRole('button', { name: day, exact: true })
    if (await tab.count()) await tab.click()
    await page.waitForTimeout(250)
    const exportBtn = page.getByRole('button', { name: 'Export day' })
    if ((await exportBtn.count()) && !(await exportBtn.isDisabled())) break
  }

  const exportBtn = page.getByRole('button', { name: 'Export day' })
  if (!(await exportBtn.count()) || (await exportBtn.isDisabled())) {
    console.log('FAIL: could not enable Export day (no grabbed walks for Chase)')
    await browser.close()
    process.exit(1)
  }

  // Photo backup prefs visible on My schedule
  const backupBtn = page.getByRole('button', { name: 'Photo backup' })
  if (await backupBtn.count()) {
    await backupBtn.click()
    await page.getByLabel('Arami backup cadence').waitFor({ timeout: 5000 })
    const cadence = page.getByLabel('Arami backup cadence')
    await cadence.selectOption('weekly')
    await cadence.selectOption('daily')
    await page.getByRole('button', { name: 'Hide photo backup' }).click()
  } else {
    console.log('FAIL: Photo backup prefs control missing')
    await browser.close()
    process.exit(1)
  }

  await exportBtn.click()
  await page.getByText('Exported K9 day').waitFor({ timeout: 10000 })

  const takePhoto = page
    .locator('label.personal-photo-btn')
    .filter({ hasText: 'Take photo' })
    .first()
  const galleryPick = page
    .locator('label.personal-photo-btn')
    .filter({ hasText: 'Choose from gallery' })
    .first()
  await takePhoto.waitFor({ timeout: 10000 })
  await galleryPick.waitFor({ timeout: 5000 })

  const galleryInput = galleryPick.locator('input[type="file"]')
  const hasMultiple = await galleryInput.evaluate(
    (el) => el instanceof HTMLInputElement && el.multiple,
  )
  if (!hasMultiple) {
    console.log('FAIL: Choose from gallery input missing multiple attribute')
    await browser.close()
    process.exit(1)
  }

  // Camera path (single)
  await takePhoto.locator('input[type="file"]').setInputFiles(tinyPngPath())
  await page.waitForTimeout(2000)

  // Gallery multi-select: two files in one pick into the same visit gallery
  await galleryInput.setInputFiles([
    tinyPngPath('probe-photo-2.png'),
    tinyPngPath('probe-photo-3.png'),
  ])
  await page.waitForTimeout(3000)

  const flash = page.locator('.personal-flash').first()
  const err = page.locator('.personal-error').first()
  const gallery = page.locator('.visit-photo-gallery').first()
  const flashText = (await flash.count()) ? (await flash.textContent()) || '' : ''
  const errText = (await err.count()) ? (await err.textContent()) || '' : ''
  const hasGallery = (await gallery.count()) > 0
  const galleryCountText =
    (await gallery.locator('.drive-snapshot-title').first().textContent()) || ''

  console.log('flash:', flashText.trim() || '(none)')
  console.log('error:', errText.trim() || '(none)')
  console.log('gallery:', hasGallery, galleryCountText.trim())
  console.log('galleryMultiple:', hasMultiple)
  console.log('storageUploadsOnCapture:', storageUploads.length, storageUploads)
  console.log('pageErrors:', errors)

  const blocked =
    /sign-in required|AccessDenied|not allowed|permission denied/i.test(
      errText,
    )
  const localOnlyFlash =
    /this device/i.test(flashText) || /photos saved on this device/i.test(flashText)
  const threePhotos = /Gallery · 3 photo/i.test(galleryCountText)
  const ok =
    hasGallery &&
    hasMultiple &&
    !blocked &&
    localOnlyFlash &&
    threePhotos &&
    storageUploads.length === 0

  await browser.close()
  if (!ok) {
    console.log(
      'FAIL: expected Take photo + multi gallery pick → local gallery (3) with no cloud upload',
    )
    process.exit(1)
  }
  console.log(
    'PASS: Take photo + multi Choose from gallery saved locally; no Arami/pet-photos upload on capture',
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
