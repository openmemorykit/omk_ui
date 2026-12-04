import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { buildMatrix, captureUrl } from './capture/matrix.mjs'
import { serveStatic } from './capture/serve.mjs'

const PLAYWRIGHT_MODULE = '/pw'
const ROOT = '.preview-dist'
const GAME_BROWSER_ZOOM_FLAG = '--disable-blink-features=StandardizedBrowserZoom'
const CAPTURE_NAME = 'radial-1280x720-base'
const AIMED_SELECTOR = '[role="menuitem"].is-aimed'
const CAPTURE_READY = 'true'
const READY_LIMIT_MS = 10_000
const SETTLE_MS = 300
const HALF = 2
const SCALE_DIGITS = 3
const ROOT_FONT_BASE_PX = 16
const FULL_TURN = 360
const HALF_TURN = 180
const RING_INNER_UNITS = 140
const RING_OUTER_UNITS = 318
const RING_MIDDLE = (RING_INNER_UNITS + RING_OUTER_UNITS) / HALF

async function aimedAt(page, x, y) {
  await page.mouse.move(x, y)
  await page.waitForTimeout(SETTLE_MS)
  return page.$$eval(AIMED_SELECTOR, (items) => items.map((item) => item.textContent.trim()))
}

async function main() {
  const capture = buildMatrix().find((entry) => entry.name === CAPTURE_NAME)
  const { chromium } = createRequire(import.meta.url)(PLAYWRIGHT_MODULE)
  const server = await serveStatic(resolve(ROOT), 0)
  const browser = await chromium.launch({ args: [GAME_BROWSER_ZOOM_FLAG] })
  const failures = []
  try {
    const page = await browser.newPage({ viewport: { width: capture.width, height: capture.height } })
    await page.goto(`http://127.0.0.1:${server.port}${captureUrl(capture)}`, { waitUntil: 'load' })
    await page.waitForFunction((ready) => globalThis.document.documentElement.dataset.captureReady === ready, CAPTURE_READY, { timeout: READY_LIMIT_MS, polling: 'raf' })
    const view = page.viewportSize()
    const center = { x: view.width / HALF, y: view.height / HALF }
    const { names, scale } = await page.evaluate((basePx) => ({
      names: [...globalThis.document.querySelectorAll('.omk-radial__label')].map((item) => item.textContent.trim()),
      scale: (parseFloat(globalThis.getComputedStyle(globalThis.document.documentElement).fontSize) / basePx) * Number(globalThis.getComputedStyle(globalThis.document.documentElement).getPropertyValue('--radial-fit') || 1),
    }), ROOT_FONT_BASE_PX)
    const radius = RING_MIDDLE * scale
    const labels = names.map((text, index) => {
      const angle = (index * FULL_TURN * Math.PI) / (HALF_TURN * names.length)
      return { text, x: center.x + radius * Math.sin(angle), y: center.y - radius * Math.cos(angle) }
    })
    console.log(`wheel scale ${scale.toFixed(SCALE_DIGITS)}, sectors ${names.join(', ')}`)
    for (const label of labels) {
      const aimed = await aimedAt(page, label.x, label.y)
      console.log(`mouse on ${label.text} (${Math.round(label.x)}, ${Math.round(label.y)}): aimed ${aimed.join(', ') || 'nothing'}`)
      if (aimed.length !== 1 || !aimed[0].includes(label.text)) failures.push(`mouse on ${label.text} aims ${aimed.join(', ') || 'nothing'}`)
    }
    const before = await aimedAt(page, labels[0].x, labels[0].y)
    const atCenter = await aimedAt(page, center.x, center.y)
    console.log(`mouse on the centre (${Math.round(center.x)}, ${Math.round(center.y)}): aimed ${atCenter.join(', ') || 'nothing'}, as before: ${before.join(', ')}`)
    if (atCenter.join() !== before.join()) failures.push(`centre of the wheel (dead zone) moves the aim from ${before.join()} to ${atCenter.join()}`)
  } finally {
    await browser.close()
    await server.close()
  }
  failures.forEach((failure) => console.log(`FAIL ${failure}`))
  console.log(failures.length === 0 ? 'ok   aim in 1280x720 with the pre-128 zoom behaviour' : 'aim check failed')
  process.exitCode = failures.length === 0 ? 0 : 1
}

await main()
