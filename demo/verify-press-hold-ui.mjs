/**
 * Desktop + touch press-hold reorder against demo/press-hold-harness.html
 * Run: node demo/verify-press-hold-ui.mjs
 */
import { chromium, devices } from 'playwright'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)))
const html = readFileSync(join(root, 'press-hold-harness.html'), 'utf8')

const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(html)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const { port } = server.address()
const url = `http://127.0.0.1:${port}/`

async function run(label, contextFactory) {
  const browser = await chromium.launch({ headless: true })
  const context = await contextFactory(browser)
  const page = await context.newPage()
  await page.goto(url)
  // Start mid-page so a body overflow:hidden style would visibly jump.
  await page.evaluate(() => window.scrollTo(0, 140))
  const scrollBefore = await page.evaluate(() => window.scrollY)
  const first = page.locator('li').first()
  const box = await first.boundingBox()
  if (!box) throw new Error(`${label}: no box`)

  // Press-hold then drag down past the third item
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(500)
  const lockedAt = await page.locator('#scroll-probe').getAttribute('data-locked-at')
  const bodyTop = await page.evaluate(() => document.body.style.top)
  if (lockedAt == null) {
    throw new Error(`${label}: drag did not lock scroll`)
  }
  if (Math.abs(Number(lockedAt) - scrollBefore) > 1) {
    throw new Error(
      `${label}: drag-start scroll jumped (before=${scrollBefore} lockedAt=${lockedAt})`,
    )
  }
  if (bodyTop !== `-${lockedAt}px`) {
    throw new Error(`${label}: expected fixed top -${lockedAt}px, got ${bodyTop}`)
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 4, {
    steps: 12,
  })
  await page.mouse.up()
  await page.waitForTimeout(100)
  const log = await page.locator('#log').innerText()
  const order = await page.locator('li').evaluateAll((els) =>
    els.map((e) => e.dataset.id),
  )
  const scrollAfter = await page.evaluate(() => window.scrollY)
  await browser.close()
  if (!log.includes('reordered')) {
    throw new Error(`${label}: expected reorder log, got "${log}" order=${order}`)
  }
  if (order[0] === 'a') {
    throw new Error(`${label}: Alfie should have moved, got ${order}`)
  }
  if (Math.abs(scrollAfter - Number(lockedAt)) > 2) {
    throw new Error(
      `${label}: scroll not restored after drop (after=${scrollAfter} lockedAt=${lockedAt})`,
    )
  }
  console.log(
    `${label}: ok → ${order.join(',')} scrollLocked=${lockedAt} (${log})`,
  )
}

try {
  await run('desktop', (b) => b.newContext())
  await run('touch', (b) =>
    b.newContext({
      ...devices['iPhone 13'],
      hasTouch: true,
    }),
  )
  // Scroll-cancel: move before hold completes
  {
    const browser = await chromium.launch({ headless: true })
    const page = await (await browser.newContext()).newPage()
    await page.goto(url)
    const first = page.locator('li').first()
    const box = await first.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(80)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40, {
      steps: 4,
    })
    await page.mouse.up()
    const log = await page.locator('#log').innerText()
    const order = await page.locator('li').evaluateAll((els) =>
      els.map((e) => e.dataset.id),
    )
    await browser.close()
    if (order.join(',') !== 'a,b,c,d,e') {
      throw new Error(`scroll-cancel changed order: ${order}`)
    }
    console.log(`scroll-cancel: ok (${log})`)
  }
  console.log('verify-press-hold-ui: ok')
} finally {
  server.close()
}
