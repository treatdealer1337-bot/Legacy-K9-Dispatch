/**
 * Headless check: sitting intake shows a clickable date-range calendar
 * (not typed date fields) and range selection updates the summary.
 */
import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PORTAL_DEMO_CLIENT } from './portal-demo-identity.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'demo', 'sit-calendar')
mkdirSync(out, { recursive: true })

function loadEnv() {
  const env = { ...process.env }
  for (const name of ['.env.local', '.env']) {
    const p = join(root, name)
    if (!existsSync(p)) continue
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (!m) continue
      let v = m[2].trim()
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1)
      }
      if (!env[m[1]]) env[m[1]] = v
    }
  }
  return env
}

const env = loadEnv()
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY')
  process.exit(1)
}

const sb = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const { data, error } = await sb.auth.signInAnonymously()
if (error) throw error
const session = data.session

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({
  viewport: { width: 390, height: 900 },
  isMobile: true,
  hasTouch: true,
})
await context.addInitScript((payload) => {
  localStorage.setItem('l9k-client-auth', JSON.stringify(payload))
}, {
  access_token: session.access_token,
  refresh_token: session.refresh_token,
  expires_at: session.expires_at,
  expires_in: session.expires_in,
  token_type: session.token_type,
  user: session.user,
})

const page = await context.newPage()
const base = process.env.PORTAL_BASE || 'http://127.0.0.1:5173'
await page.goto(`${base}/client.html`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

async function shot(name) {
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true })
}

if (await page.getByRole('heading', { name: 'About you' }).count()) {
  const fill = async (label, value) => {
    await page.getByRole('textbox', { name: label, exact: true }).fill(value)
  }
  await fill('Your name', PORTAL_DEMO_CLIENT.name)
  await fill('Phone', PORTAL_DEMO_CLIENT.phone)
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.waitForTimeout(1200)
}

if (await page.getByRole('heading', { name: 'Care agreement', exact: true }).count()) {
  await page.locator('label.check input[type="checkbox"]').first().check()
  await page
    .locator('label.field')
    .filter({ hasText: /Type your full name/i })
    .locator('input')
    .fill(PORTAL_DEMO_CLIENT.name)
  await page.getByRole('button', { name: /Sign|Agree|Continue/i }).first().click()
  await page.waitForTimeout(1500)
}

// Open pet-sitting intake from home.
const sitBtn = page.getByRole('button', { name: /Pet-sitting intake|Sitting intake/i }).first()
if ((await sitBtn.count()) === 0) {
  await shot('01-no-sit-button')
  throw new Error('Could not find pet-sitting intake button on home')
}
await sitBtn.click()
await page.waitForTimeout(800)
await shot('02-intake-open')

const typedDates = await page.locator('input[type="date"]').count()
if (typedDates > 0) {
  throw new Error(`Expected no typed date inputs, found ${typedDates}`)
}

const cal = page.locator('.date-range-cal')
if ((await cal.count()) !== 1) {
  throw new Error('Date range calendar missing on sitting intake')
}

// Pick start then end within the visible month (prefer mid-month days).
const days = page.locator('.date-range-cal-day:not(.is-disabled)')
const count = await days.count()
if (count < 5) throw new Error(`Not enough selectable days (${count})`)
await days.nth(2).click()
await page.waitForTimeout(200)
await days.nth(6).click()
await page.waitForTimeout(300)
await shot('03-range-selected')

const summary = await page.locator('.date-range-cal-summary').innerText()
if (!/Sit range/i.test(summary) || !summary.includes('→')) {
  throw new Error(`Range summary not set: ${summary}`)
}

const endpoints = await page.locator('.date-range-cal-day.is-endpoint').count()
if (endpoints < 1) {
  throw new Error('Expected start/end endpoint styling')
}

console.log('OK sit calendar range selection')
console.log(summary.replace(/\s+/g, ' ').trim())
await browser.close()
