import { describe, expect, it } from 'vitest'
import { formatReport, median, summarize, type BenchRun } from '../eval/bench-report'

const run = (path: BenchRun['path'], success: boolean, toolCalls: number, tokens: number, ms: number): BenchRun => ({ path, success, toolCalls, tokens, ms })

describe('agent benchmark report', () => {
  it('takes the median, the mean of the middle two for an even count', () => {
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeNaN()
  })

  it('summarizes each path: success count, and medians over successful runs only', () => {
    const runs = [
      run('webmcp', true, 4, 9_000, 8_000),
      run('webmcp', true, 6, 11_000, 12_000),
      run('webmcp', false, 25, 90_000, 60_000),
      run('a11y', true, 14, 70_000, 40_000)
    ]
    expect(summarize(runs)).toEqual([
      { path: 'webmcp', runs: 3, successes: 2, toolCalls: 5, tokens: 10_000, ms: 10_000 },
      { path: 'a11y', runs: 1, successes: 1, toolCalls: 14, tokens: 70_000, ms: 40_000 }
    ])
  })

  it('formats a table, with a dash when no run of a path succeeded', () => {
    const table = formatReport(summarize([run('webmcp', true, 4, 9_000, 8_000), run('a11y', false, 25, 90_000, 60_000)]))
    expect(table).toContain('| webmcp | 1/1 | 4 | 9000 | 8.0 |')
    expect(table).toContain('| a11y | 0/1 | – | – | – |')
  })
})
