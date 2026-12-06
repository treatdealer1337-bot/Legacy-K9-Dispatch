/**
 * LH-19 / LH-31 / LH-41 / LH-58 smoke: claim → My schedule → Take photo +
 * multi Choose from gallery → local IndexedDB gallery (no portal auth / no
 * immediate Arami upload). Requires Vite at VERIFY_BASE (default
 * http://127.0.0.1:5173).
 *
 * Regression guard: gallery multi-select must snapshot FileList before
 * clearing the input (live FileList empties with value='').
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const base = process.env.VERIFY_BASE || 'http://127.0.0.1:5173'

/** Distinct 64×64 PNGs so JPEG compress + gallery URL dedupe keeps each capture. */
const PROBE_PNGS = {
  'probe-photo.png':
    'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAABb0lEQVR4AeyXQa4BQRRFDwZiARhYhpmwApuQ2EBNrcLMDizE1ITEDqzBTMSPb9A/HT+qIqku791KSrrbS7rueafobt/h7nm2cT4EwLkAyAAZ4JyAtoBzAfQjqC2gLeCcgLaAcwH8/QvUG64tUCfi7VwGeOt4Pa8MqBPxdp7XgF4PNhu43eB0KoJ1PgCTCRyPsFxCq0UpIw+A4RB2u2fm2Qyu1+dxAZ95AHS7sN3CeAz7fQGxqyXkAXA+w2IBl0t150KO8gAoJOyrZQjAKyqerskA691+l08GvCNk/fs8BsznsF5Xs9OBx9Ph32ujUSOs8wCYTiEECAFCgAeAfh9CgBAgBBgMDANYrfh9AXq8BP03DweaGHkMaCJZ5D0FIBKU2TIZYLa1kcFkQCQos2UywGxrI4PJgEhQX1OWulAZkErMWr0MsNbR1DwyIJWYtXoZYK2jqXlkQCoxa/UywFpHU/PIgFRi1uplwLd39NP1/wAAAP//1yXs1AAAAAZJREFUAwBAkqQBbo0WtgAAAABJRU5ErkJggg==',
  'probe-photo-2.png':
    'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAACCklEQVR4AeyWsUsDMRTGf4oIrgqCTrq7qIuDCi46ugniJnRSwcldcXAT0UmdOrh2EtrBTf0LSqFLpYUO3SwUxC767orQHpVyii/n5eXj0uaaXvJ+70tyw3z4rWE8LwbAcwNgDjAHeE7AloDnBrBN0JaALQHPCdgS8NwA/p0C0YTbEogS8a1tDvAt49F4zQFRIr611RwwzTS3ogoV3kV16tyLFll0ylwFwDjjPIl22eVVlCXLi2iddZ5F88zjqqgAOOGEGdEBByyIMmRYFm2xxajomGNcFRUAE0zwKLrhpifOHDneRHPM9dzXbKgA2GabFVGbdk9sk0wyJmrR6rmv2VAB8F1Ae+yFPxUohJ8uKmcAlljiSFSmzKnIRfDBmE4A7LPPg6hGjQ1Rk2YwFyeXOoBzzrkUlSixKqpSdRL416CqAK655lCUJ8+aqEGDvy6Dnq8G4IorOf0z3Ik22cTlzt8NRQVA8MIT7PgXXLAjih6H3RPS/q4C4IyzMK4RRgj2gH7XFFNhH+1KBcAss2FcgQuCPaDfFbwthp2UKxUAQwxWkaJy6J3hVAB0hkpmbQCSmRe9WZkD9FgncyRzQDLzojcrc4Ae62SOZA5IZl5+Pqu4/zQHxCWWtv7mgLRlNG485oC4xNLW3xyQtozGjcccEJdY2vqbA9KW0bjxmAPiEktbf3PAf8/ob+f/CQAA//8pfIT4AAAABklEQVQDAAp82AG60mW/AAAAAElFTkSuQmCC',
  'probe-photo-3.png':
    'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAACaElEQVR4AeyZzytEURTHP02SDXs2fpUoKSs/s7CwkiUKCwtlayXKwsqKFVtJCEXJxk7KTlIslJL8+gds5Fe8O28z856ebmbONPee6b1p3j133jnfz/nOfe81Kfj+9nkPAOD1SwF43f5AvDoggOD1pg7wuv2BeHVAAMHrTR3gdfsD8eqAAILXmzrAt/ZH9aoDokR8O1YH+NbxqF51QJSIb8diDqirg81NuL+Htzd4eID9fWhuLixyEQBtbXBxAUND8PwM6+vw+AgDA3B2Bt3dhYMgAmBhASoqoL8fOjthYgK6umBkBMrKYHracQA3N7CzA0dH2UL39uDzE+rrs8clj0QcMDkJw8NxWbW1UFIS/iziUZmRlEyaeBaz+G1shH/KLS/H41Ij4gBeXkLRV1dQXg6Dg3BwICU3nkccwMoKrK2BAdDUBEtL0NERL0xqRBzAzAyMj0NLC4yNQVUVbG1BaamU5Ow84gAy05s14PgYamqgtTUzkrvPf50p7wDMJe7uDq6vSa/40YLMZdCMfX2Zd/k9le+Ut7ekb3YaG2F2FlIZGfv6oLcXXl/h8jLflfx+/oxyfp+Qi9GpqfCGZ34enp5gdRVOTsIbI/Pbn5uD9/dcZLI/hwiA7W1ob4fDQ/j4gNFRaGiA01PSzweLi/aF5+obIgBMsefn4cNPdXW44ldWQk8P7O6aaOF2MQCFk5icWQEk83E/qg5wv8fJCtUByXzcj6oD3O9xskJ1QDKf4ovaVqwOsCXm2nx1gGsdtdWjDrAl5tp8dYBrHbXVow6wJebafHWAax211aMOsCXm2nx1QLF39L/1/wAAAP//zVTc6wAAAAZJREFUAwCAlegBQUPuPAAAAABJRU5ErkJggg==',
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

  // Skip staff PIN for local smoke (same 30-min unlock key the gate uses).
  await page.addInitScript(() => {
    localStorage.setItem(
      'lk9-staff-unlocked-until',
      String(Date.now() + 30 * 60 * 1000),
    )
  })

  await page.goto(base, { waitUntil: 'networkidle', timeout: 90000 })

  // Prefer Schedule board, then grab a Chase stop
  await page.getByRole('button', { name: 'Schedule' }).click().catch(() => {})
  await page.waitForTimeout(500)

  const fri = page.getByRole('button', { name: 'Fri', exact: true })
  if (await fri.count()) await fri.click()
  await page.waitForTimeout(500)

  const grabChase = page.getByRole('button', { name: 'Grab', exact: true }).first()
  if (await grabChase.count()) {
    await grabChase.click()
    await page.waitForTimeout(400)
  } else {
    const chaseChip = page
      .locator('button.claim-btn')
      .filter({ hasText: 'Chase' })
      .first()
    if (await chaseChip.count()) await chaseChip.click()
  }

  // Today is where photo controls live (Export day / My schedule merged away)
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Chase', exact: true }).click()
  await page.waitForTimeout(600)

  // Match day tabs until a visit card with photo controls appears
  let foundCard = false
  for (const day of ['Fri', 'Thu', 'Wed', 'Tue', 'Mon', 'Sat', 'Sun']) {
    const tab = page.getByRole('button', { name: day, exact: true })
    if (await tab.count()) await tab.click()
    await page.waitForTimeout(250)
    const take = page
      .locator('label.personal-photo-btn')
      .filter({ hasText: 'Take photo' })
    if (await take.count()) {
      foundCard = true
      break
    }
  }
  if (!foundCard) {
    console.log('FAIL: no personal visit card with Take photo for Chase')
    await browser.close()
    process.exit(1)
  }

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
  await page.waitForTimeout(2500)

  // Gallery multi-select: two files in one pick into the same visit gallery.
  // This also asserts FileList is snapshotted before input clear.
  await galleryInput.setInputFiles([
    tinyPngPath('probe-photo-2.png'),
    tinyPngPath('probe-photo-3.png'),
  ])
  await page.waitForTimeout(4000)

  const flash = page.locator('.personal-flash').first()
  const err = page.locator('.personal-error').first()
  const gallery = page.locator('.visit-photo-gallery').first()
  const flashText = (await flash.count()) ? (await flash.textContent()) || '' : ''
  const errText = (await err.count()) ? (await err.textContent()) || '' : ''
  const hasGallery = (await gallery.count()) > 0
  const galleryCountText =
    (await gallery.locator('.drive-snapshot-title').first().textContent()) || ''

  // IndexedDB should hold 3 photos for this visit
  const idbCount = await page.evaluate(async () => {
    return new Promise((resolve) => {
      const req = indexedDB.open('lk9-visit-photos', 1)
      req.onerror = () => resolve(-1)
      req.onsuccess = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('photos')) {
          resolve(0)
          return
        }
        const tx = db.transaction('photos', 'readonly')
        const getAll = tx.objectStore('photos').getAll()
        getAll.onsuccess = () => resolve((getAll.result || []).length)
        getAll.onerror = () => resolve(-1)
      }
    })
  })

  console.log('flash:', flashText.trim() || '(none)')
  console.log('error:', errText.trim() || '(none)')
  console.log('gallery:', hasGallery, galleryCountText.trim())
  console.log('galleryMultiple:', hasMultiple)
  console.log('idbPhotos:', idbCount)
  console.log('storageUploadsOnCapture:', storageUploads.length, storageUploads)
  console.log('pageErrors:', errors)

  const blocked =
    /sign-in required|AccessDenied|not allowed|permission denied/i.test(
      errText,
    )
  const localOnlyFlash =
    /this device/i.test(flashText) ||
    /photos saved on this device/i.test(flashText)
  const threePhotos = /Gallery · 3 photo/i.test(galleryCountText)
  const ok =
    hasGallery &&
    hasMultiple &&
    !blocked &&
    localOnlyFlash &&
    threePhotos &&
    idbCount >= 3 &&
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
