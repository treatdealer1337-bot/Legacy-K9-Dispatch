/**
 * Unit smoke: prove FileList is live — clearing input.value empties a held
 * FileList reference, while Array.from(...) before clear keeps the files.
 * Guards the LH-58 gallery multi-select regression.
 */
import { chromium } from 'playwright'

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  await page.setContent(`
    <input id="multi" type="file" multiple accept="image/*" />
    <pre id="out"></pre>
  `)

  const result = await page.evaluate(async () => {
    const input = document.getElementById('multi')
    const mk = (name, byte) =>
      new File([new Uint8Array([byte])], name, { type: 'image/png' })
    const dt = new DataTransfer()
    dt.items.add(mk('a.png', 1))
    dt.items.add(mk('b.png', 2))
    dt.items.add(mk('c.png', 3))
    input.files = dt.files

    // Bug path (PR #38): hold live FileList, then clear
    const live = input.files
    const liveCountBefore = live.length
    input.value = ''
    const liveCountAfter = live.length

    // Reset files
    const dt2 = new DataTransfer()
    dt2.items.add(mk('a.png', 1))
    dt2.items.add(mk('b.png', 2))
    dt2.items.add(mk('c.png', 3))
    input.files = dt2.files

    // Fix path: snapshot with Array.from before clear
    const snap = Array.from(input.files)
    input.value = ''
    return {
      liveCountBefore,
      liveCountAfter,
      snapCountAfterClear: snap.length,
      snapNames: snap.map((f) => f.name),
    }
  })

  await browser.close()
  console.log(JSON.stringify(result, null, 2))

  const ok =
    result.liveCountBefore === 3 &&
    result.liveCountAfter === 0 &&
    result.snapCountAfterClear === 3

  if (!ok) {
    console.log('FAIL: FileList live-clear / Array.from snapshot semantics unexpected')
    process.exit(1)
  }
  console.log(
    'PASS: live FileList empties on value=""; Array.from before clear keeps files',
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
