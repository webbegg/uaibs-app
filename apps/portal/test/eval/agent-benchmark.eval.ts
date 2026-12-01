// Agent benchmark (T5): the same model books the same room twice, once
// through the page's WebMCP tools and once by driving the accessibility
// tree, the way an agent drives a page without WebMCP. Reports success,
// tool calls, input and output tokens, and time (median of BENCH_RUNS runs
// per path).
//
// Opt-in, because it builds the app, drives a browser and spends tokens:
// `BENCH=1 pnpm eval test/eval/agent-benchmark.eval.ts`. The model runs on
// ANTHROPIC_API_KEY (or NUXT_ANTHROPIC_API_KEY) when set, else on the local
// Claude Code login (`claude` signed in with your plan); BENCH_DRIVER=api or
// claude-code forces one. Needs a Chromium for playwright-core: run
// `pnpm --filter @uai/portal exec playwright-core install chromium` once, or set
// BENCH_CHROME to a Chrome binary. Optional: BENCH_RUNS (default 3),
// BENCH_MODEL (default the composer model), BENCH_API_PORT (default 3911).
//
// The portal forwards /api to the api (apps/api), so the benchmark builds
// and starts the api first, without a model key, and points the portal at it.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { setup } from '@nuxt/test-utils/e2e'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { benchRun } from './agent-bench'
import { apiDriver, claudeCodeDriver, pickDriver } from './bench-drivers'
import { formatReport, parseRuns, summarize, type BenchRun } from './bench-report'

const enabled = process.env.BENCH === '1'
const RUNS = enabled ? parseRuns(process.env.BENCH_RUNS) : 0
const MODEL = process.env.BENCH_MODEL || process.env.NUXT_COMPOSER_MODEL || 'claude-haiku-5-5'
const choice = enabled ? pickDriver(process.env) : undefined

const API_DIR = fileURLToPath(new URL('../../../api', import.meta.url))
const API_PORT = Number(process.env.BENCH_API_PORT || 3911)
const NO_KEY = { ANTHROPIC_API_KEY: '', NUXT_ANTHROPIC_API_KEY: '' }

const answers = () => fetch(`http://127.0.0.1:${API_PORT}/api/a2ui/tools`, { signal: AbortSignal.timeout(2_000) }).then(r => r.ok, () => false)

/** Builds and starts the api; resolves once it answers, fails if it exits or the port is taken. */
async function startApi(): Promise<ChildProcess> {
  // Something else answering on the port would pass for the api.
  if (await answers()) throw new Error(`port ${API_PORT} is already in use; set BENCH_API_PORT`)
  const build = spawnSync('pnpm', ['run', 'build'], { cwd: API_DIR, stdio: 'inherit', timeout: 300_000 })
  if (build.status !== 0) throw new Error('the api build failed')
  const api = spawn('node', ['.output/server/index.mjs'], { cwd: API_DIR, stdio: 'inherit', env: { ...process.env, ...NO_KEY, PORT: String(API_PORT) } })
  let exited: number | string | null | undefined
  api.once('exit', (code) => {
    exited = code
  })
  api.once('error', (err) => {
    exited = err.message
  })
  for (let i = 0; i < 100 && exited === undefined; i++) {
    if (await answers()) return api
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  api.kill()
  throw new Error(exited === undefined ? `the api did not start on port ${API_PORT}` : `the api exited (code ${exited})`)
}

describe.skipIf(!enabled)('agent benchmark: WebMCP tools vs the accessibility tree', async () => {
  // In hooks, not the suite body: Vitest runs the body of a skipped suite to
  // collect it, and a plain `pnpm eval` must not build or start anything.
  let api: ChildProcess | undefined
  beforeAll(async () => {
    api = await startApi()
  }, 400_000)
  afterAll(() => {
    api?.kill()
  })
  await setup({
    rootDir: fileURLToPath(new URL('../..', import.meta.url)),
    browser: true,
    browserOptions: { type: 'chromium', launch: process.env.BENCH_CHROME ? { executablePath: process.env.BENCH_CHROME } : {} },
    // The server composes no page (no key): both paths face the same standard page.
    env: { ...NO_KEY, NUXT_API_URL: `http://127.0.0.1:${API_PORT}` },
    setupTimeout: 600_000
  })

  it(`books a room, ${RUNS} runs per path`, async () => {
    const driver = choice!.kind === 'api' ? apiDriver(choice!.key, MODEL) : claudeCodeDriver(MODEL)
    const runs: BenchRun[] = []
    for (let i = 0; i < RUNS; i++) {
      for (const path of ['webmcp', 'a11y'] as const) {
        // A run that throws (API error past its retries, a hung page) is a
        // failed run, not the end of the benchmark.
        const run = await benchRun(path, driver).catch((err: unknown): BenchRun => {
          console.info(`[bench] ${path} #${i + 1}: error: ${err instanceof Error ? err.message : String(err)}`)
          return { path, success: false, toolCalls: 0, inputTokens: 0, outputTokens: 0, ms: 0 }
        })
        console.info(`[bench] ${path} #${i + 1}: ${run.success ? 'booked' : 'FAILED'} · ${run.toolCalls} tool calls · ${run.inputTokens} in / ${run.outputTokens} out tokens · ${(run.ms / 1000).toFixed(1)}s`)
        runs.push(run)
      }
    }
    const rows = summarize(runs)
    console.info(`[bench] ${driver.label}, ${RUNS} runs per path\n${formatReport(rows)}`)
    // The product claim: through its tools, an agent books reliably.
    expect(rows.find(r => r.path === 'webmcp')?.successes ?? 0).toBeGreaterThanOrEqual(Math.ceil(RUNS / 2))
  }, 20 * 60_000)
})
