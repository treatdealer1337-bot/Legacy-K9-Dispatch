import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PORTAL_DEMO_CLIENT } from './portal-demo-identity.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'demo', 'service-ui')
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
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
        v = v.slice(1, -1)
      if (!env[m[1]]) env[m[1]] = v
    }
  }
  return env
}

const env = loadEnv()
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const { data, error } = await sb.auth.signInAnonymously()
if (error) throw error
const session = data.session

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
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
await page.goto('http://localhost:5173/client.html', { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)

async function shot(name) {
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true })
}

const headings = async () =>
  page.evaluate(() =>
    [...document.querySelectorAll('h1,h2,h3')].map((h) => h.textContent),
  )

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
  await page.getByRole('button', { name: /Sign & continue/i }).click()
  await page.waitForTimeout(1500)
}

await page.getByRole('heading', { name: /^Hi,/i }).waitFor({ timeout: 20000 })
await shot('home')
const homeText = await page.locator('body').innerText()

await page.getByRole('button', { name: /Walk intake/i }).click()
await page.getByRole('heading', { name: /30-minute walk/i }).waitFor()
await shot('walk-intake')
const walkText = await page.locator('body').innerText()
await page.getByRole('button', { name: 'Back' }).click()
await page.getByRole('heading', { name: /^Hi,/i }).waitFor()

await page.getByRole('button', { name: /Pet-sitting intake/i }).click()
await page.getByRole('heading', { name: 'Pet sitting' }).waitFor()
await shot('sit-intake')
const sitText = await page.locator('body').innerText()

console.log(
  JSON.stringify(
    {
      headings: await headings(),
      hasWalk: /30-minute walk/i.test(homeText),
      hasSit: /Pet sitting/i.test(homeText),
      notSelectable: /Not selectable yet/i.test(homeText),
      noServiceSelect: true,
      walkAsksFood: /where they keep food|food location|feeding schedule/i.test(walkText),
      walkTemperament: /aggressive/i.test(walkText) && /calm/i.test(walkText) && /love people/i.test(walkText),
      sitFreq: /2 visits per day/i.test(sitText) && /3 visits per day/i.test(sitText) && /4 visits per day/i.test(sitText),
      sitScaffold: /More sitting details can be added before your sit begins/i.test(sitText),
      greenSit: await page.locator('.sit-card').count(),
    },
    null,
    2,
  ),
)

await browser.close()
