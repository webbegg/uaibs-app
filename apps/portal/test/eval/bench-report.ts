// The agent benchmark's numbers (agent-benchmark.eval.ts): one row per path.

/** How the agent used the page: its WebMCP tools, or the accessibility tree like a screen reader. */
export type BenchPath = 'webmcp' | 'a11y'

export interface BenchRun {
  path: BenchPath
  /** Checkout opened. */
  success: boolean
  toolCalls: number
  /** Apart, because they are priced apart, and the a11y path sends large snapshots as input. */
  inputTokens: number
  outputTokens: number
  ms: number
}

export interface BenchSummary {
  path: BenchPath
  runs: number
  successes: number
  /** Medians over the successful runs; NaN when none succeeded. */
  toolCalls: number
  inputTokens: number
  outputTokens: number
  ms: number
}

export function median(values: number[]): number {
  if (!values.length) return Number.NaN
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/** Per path, in order of first appearance. A failed run's cost is not a cost of doing the task. */
export function summarize(runs: BenchRun[]): BenchSummary[] {
  const paths = [...new Set(runs.map(r => r.path))]
  return paths.map((path) => {
    const all = runs.filter(r => r.path === path)
    const ok = all.filter(r => r.success)
    return {
      path,
      runs: all.length,
      successes: ok.length,
      toolCalls: median(ok.map(r => r.toolCalls)),
      inputTokens: median(ok.map(r => r.inputTokens)),
      outputTokens: median(ok.map(r => r.outputTokens)),
      ms: median(ok.map(r => r.ms))
    }
  })
}

const cell = (n: number, digits = 0) => Number.isNaN(n) ? '–' : n.toFixed(digits)

export function formatReport(rows: BenchSummary[]): string {
  return [
    '| path | success | tool calls | input tokens | output tokens | seconds |',
    '|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.path} | ${r.successes}/${r.runs} | ${cell(r.toolCalls)} | ${cell(r.inputTokens)} | ${cell(r.outputTokens)} | ${cell(r.ms / 1000, 1)} |`)
  ].join('\n')
}

/** BENCH_RUNS: a whole number of at least 1; 3 when unset. */
export function parseRuns(value: string | undefined): number {
  if (value === undefined) return 3
  const runs = Number(value)
  if (value.trim() === '' || !Number.isInteger(runs) || runs < 1) throw new Error(`BENCH_RUNS must be a whole number of at least 1, got "${value}"`)
  return runs
}

/** The checkout page (layer-storefront, app/pages/booking/index.vue), and nothing that merely starts with it. */
export const isCheckout = (pathname: string) => /^\/booking\/?$/.test(pathname)

/** Long tool output, cut with a marker so the model knows it saw only part of it. */
export function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n[truncated: ${text.length - max} more characters]`
}
