/**
 * LH-19 smoke: claim a walk → Export day → Take photo → gallery without portal auth.
 * Requires Vite at VERIFY_BASE (default http://127.0.0.1:5173).
 */
import { writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const base = process.env.VERIFY_BASE || 'http://127.0.0.1:5173'

function tinyPngPath() {
  const tmp = join(root, 'demo', 'probe-photo.png')
  if (!existsSync(tmp)) {
    writeFileSync(
      tmp,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    )
  }
  return tmp
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))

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

  await exportBtn.click()
  await page.getByText('Exported K9 day').waitFor({ timeout: 10000 })

  const takePhoto = page.locator('label.personal-photo-btn').first()
  await takePhoto.waitFor({ timeout: 10000 })
  const input = takePhoto.locator('input[type="file"]')
  await input.setInputFiles(tinyPngPath())
  await page.waitForTimeout(2000)

  const flash = page.locator('.personal-flash').first()
  const err = page.locator('.personal-error').first()
  const gallery = page.locator('.visit-photo-gallery').first()
  const flashText = (await flash.count()) ? (await flash.textContent()) || '' : ''
  const errText = (await err.count()) ? (await err.textContent()) || '' : ''
  const hasGallery = (await gallery.count()) > 0

  console.log('flash:', flashText.trim() || '(none)')
  console.log('error:', errText.trim() || '(none)')
  console.log('gallery:', hasGallery)
  console.log('pageErrors:', errors)

  const blocked =
    /sign-in required|AccessDenied|not allowed|permission denied/i.test(
      errText,
    )
  const ok =
    hasGallery &&
    !blocked &&
    /saved|gallery/i.test(flashText)

  await browser.close()
  if (!ok) {
    console.log('FAIL: photo did not save into gallery without portal auth')
    process.exit(1)
  }
  console.log('PASS: Export day Take photo saved and gallery created')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
