// Agent benchmark (T5): the same model books the same room twice, once
// through the page's WebMCP tools and once by driving the accessibility
// tree, the way an agent drives a page without WebMCP. Reports success,
// tool calls, tokens and time (median of BENCH_RUNS runs per path).
//
// Run: `pnpm eval test/eval/agent-benchmark.eval.ts`. Needs ANTHROPIC_API_KEY
// (or NUXT_ANTHROPIC_API_KEY) and a Chromium for playwright-core: run
// `pnpm exec playwright-core install chromium` once, or set BENCH_CHROME to a
// Chrome binary. Skipped without a key. Optional: BENCH_RUNS (default 3),
// BENCH_MODEL (default the composer model).
import { fileURLToPath } from 'node:url'
import { createAnthropic } from '@ai-sdk/anthropic'
import { setup } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'
import { benchRun } from './agent-bench'
import { formatReport, summarize, type BenchRun } from './bench-report'

const key = process.env.NUXT_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY
const RUNS = Number(process.env.BENCH_RUNS ?? 3)
const MODEL = process.env.BENCH_MODEL || process.env.NUXT_COMPOSER_MODEL || 'claude-haiku-5-5'

describe.skipIf(!key)('agent benchmark: WebMCP tools vs the accessibility tree', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('../..', import.meta.url)),
    browser: true,
    browserOptions: { type: 'chromium', launch: process.env.BENCH_CHROME ? { executablePath: process.env.BENCH_CHROME } : {} },
    // The server composes no page (no key): both paths face the same standard page.
    env: { ANTHROPIC_API_KEY: '', NUXT_ANTHROPIC_API_KEY: '' },
    setupTimeout: 600_000
  })

  it(`books a room, ${RUNS} runs per path`, async () => {
    const model = createAnthropic({ apiKey: key })(MODEL)
    const runs: BenchRun[] = []
    for (let i = 0; i < RUNS; i++) {
      for (const path of ['webmcp', 'a11y'] as const) {
        const run = await benchRun(path, model)
        console.info(`[bench] ${path} #${i + 1}: ${run.success ? 'booked' : 'FAILED'} · ${run.toolCalls} tool calls · ${run.tokens} tokens · ${(run.ms / 1000).toFixed(1)}s`)
        runs.push(run)
      }
    }
    const rows = summarize(runs)
    console.info(`[bench] ${MODEL}\n${formatReport(rows)}`)
    // The product claim: through its tools, an agent books reliably.
    expect(rows.find(r => r.path === 'webmcp')!.successes).toBeGreaterThanOrEqual(Math.ceil(RUNS / 2))
  }, 20 * 60_000)
})
