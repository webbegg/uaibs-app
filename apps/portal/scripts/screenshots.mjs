// Regenerates the README screenshots in docs/screenshots/ from a running
// `pnpm dev` (portal on :3000, api on :3001). Fictional mock personas only. The
// app is light-only, so the shots are light.
//
//   pnpm dev                                   # in one terminal
//   pnpm --filter @uai/portal screenshots      # in another
//
// Needs a Chrome/Chromium: set BENCH_CHROME (or CHROME_PATH) to its binary,
// or run `pnpm --filter @uai/portal exec playwright-core install chromium`.
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const base = process.env.SHOTS_URL || 'http://localhost:3000'
const out = fileURLToPath(new URL('../../../docs/screenshots/', import.meta.url))

const CANDIDATES = [
  process.env.BENCH_CHROME,
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean)
const executablePath = CANDIDATES.find(p => existsSync(p))

const browser = await chromium.launch({ executablePath, headless: true })
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2
})
await mkdir(out, { recursive: true })

async function shot(name, path, { prepare, fullPage = false } = {}) {
  const page = await context.newPage()
  await page.goto(base + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  // Hide the Nuxt devtools badge (dev server only).
  await page.addStyleTag({ content: '#nuxt-devtools-container, [id^="nuxt-devtools"] { display: none !important }' })
  if (prepare) await prepare(page)
  await page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 78, fullPage })
  await page.close()
  console.log('wrote', `docs/screenshots/${name}.jpg`)
}

// The fallback: what every visitor gets without a model (or when a check fails).
await shot('standard-page', '/?persona=family-de')
// A hand-written page for the same persona, standing in for a composed one.
await shot('composed-page', '/dev/hotel?persona=family-de')
// A scripted agent books through the page's WebMCP tools; the visitor still clicks.
await shot('agent-flow', '/dev/agent-demo?persona=family-de', {
  prepare: async (page) => {
    await page.getByRole('button', { name: 'Run all' }).click()
    await page.waitForTimeout(4000)
  }
})

await browser.close()
