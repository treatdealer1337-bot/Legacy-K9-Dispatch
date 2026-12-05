/**
 * Local harness check for DateRangeCalendar (no portal credentials).
 * Serves via Vite; asserts click range selection + holiday notice.
 */
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'demo', 'sit-calendar')
mkdirSync(out, { recursive: true })

const port = 5179
const server = spawn(
  'npx',
  ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
)

await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('vite start timeout')), 20000)
  const onData = (buf) => {
    const text = String(buf)
    if (/Local:|ready in/i.test(text)) {
      clearTimeout(timer)
      resolve()
    }
  }
  server.stdout.on('data', onData)
  server.stderr.on('data', onData)
  server.on('error', reject)
})

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
await page.goto(`http://127.0.0.1:${port}/demo/verify-sit-calendar.html`, {
  waitUntil: 'networkidle',
})
await page.waitForSelector('.date-range-cal')

const typed = await page.locator('input[type="date"]').count()
if (typed !== 0) throw new Error(`typed date inputs present: ${typed}`)

// Navigate to December 2026 so Christmas holiday banner can appear.
for (let i = 0; i < 24; i++) {
  const title = await page.locator('.date-range-cal-nav h3').innerText()
  if (/December 2026/i.test(title)) break
  await page.getByRole('button', { name: 'Next month' }).click()
  await page.waitForTimeout(80)
}
const month = await page.locator('.date-range-cal-nav h3').innerText()
if (!/December 2026/i.test(month)) {
  throw new Error(`Could not reach December 2026 (at ${month})`)
}

await page.getByRole('gridcell', { name: /Thu, Dec 24/i }).click()
await page.waitForTimeout(120)
await page.getByRole('gridcell', { name: /Sat, Dec 26/i }).click()
await page.waitForTimeout(200)

const summary = await page.locator('.date-range-cal-summary').innerText()
if (!/Sit range/i.test(summary) || !/→/.test(summary)) {
  throw new Error(`bad summary: ${summary}`)
}

const holiday = await page.locator('.date-range-cal-holiday').innerText()
if (!/Christmas Day/i.test(holiday)) {
  throw new Error(`expected Christmas holiday notice, got: ${holiday}`)
}

const values = await page.locator('#harness-values').innerText()
if (!values.includes('2026-12-24') || !values.includes('2026-12-26')) {
  throw new Error(`harness values wrong: ${values}`)
}

await page.screenshot({
  path: join(out, 'harness-range.png'),
  fullPage: true,
})

console.log('OK harness sit calendar')
console.log(summary.replace(/\s+/g, ' ').trim())
console.log(holiday.replace(/\s+/g, ' ').trim())

await browser.close()
server.kill('SIGTERM')
process.exit(0)
