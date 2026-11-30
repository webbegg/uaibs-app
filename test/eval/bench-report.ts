// The agent benchmark's numbers (agent-benchmark.eval.ts): one row per path.

/** How the agent used the page: its WebMCP tools, or the accessibility tree like a screen reader. */
export type BenchPath = 'webmcp' | 'a11y'

export interface BenchRun {
  path: BenchPath
  /** Checkout opened. */
  success: boolean
  toolCalls: number
  tokens: number
  ms: number
}

export interface BenchSummary {
  path: BenchPath
  runs: number
  successes: number
  /** Medians over the successful runs; NaN when none succeeded. */
  toolCalls: number
  tokens: number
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
      tokens: median(ok.map(r => r.tokens)),
      ms: median(ok.map(r => r.ms))
    }
  })
}

const cell = (n: number, digits = 0) => Number.isNaN(n) ? '–' : n.toFixed(digits)

export function formatReport(rows: BenchSummary[]): string {
  return [
    '| path | success | tool calls (median) | tokens (median) | seconds (median) |',
    '|---|---|---|---|---|',
    ...rows.map(r => `| ${r.path} | ${r.successes}/${r.runs} | ${cell(r.toolCalls)} | ${cell(r.tokens)} | ${cell(r.ms / 1000, 1)} |`)
  ].join('\n')
}
