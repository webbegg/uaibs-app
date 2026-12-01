import { describe, expect, it } from 'vitest'
import { clip, formatReport, isCheckout, median, parseRuns, summarize, type BenchRun } from '../eval/bench-report'

const run = (path: BenchRun['path'], success: boolean, toolCalls: number, inputTokens: number, outputTokens: number, ms: number): BenchRun => ({ path, success, toolCalls, inputTokens, outputTokens, ms })

describe('agent benchmark report', () => {
  it('takes the median, the mean of the middle two for an even count', () => {
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeNaN()
  })

  it('summarizes each path: success count, and medians over successful runs only', () => {
    const runs = [
      run('webmcp', true, 4, 8_000, 1_000, 8_000),
      run('webmcp', true, 6, 10_000, 1_000, 12_000),
      run('webmcp', false, 25, 80_000, 10_000, 60_000),
      run('a11y', true, 14, 65_000, 5_000, 40_000)
    ]
    expect(summarize(runs)).toEqual([
      { path: 'webmcp', runs: 3, successes: 2, toolCalls: 5, inputTokens: 9_000, outputTokens: 1_000, ms: 10_000 },
      { path: 'a11y', runs: 1, successes: 1, toolCalls: 14, inputTokens: 65_000, outputTokens: 5_000, ms: 40_000 }
    ])
    expect(summarize([])).toEqual([])
  })

  it('formats a table with input and output tokens apart (they are priced apart), and a dash when no run succeeded', () => {
    const table = formatReport(summarize([run('webmcp', true, 4, 8_000, 1_000, 8_000), run('a11y', false, 25, 80_000, 10_000, 60_000)]))
    expect(table).toContain('| webmcp | 1/1 | 4 | 8000 | 1000 | 8.0 |')
    expect(table).toContain('| a11y | 0/1 | – | – | – | – |')
  })

  it('accepts a whole number of runs of at least 1, and defaults to 3', () => {
    expect(parseRuns(undefined)).toBe(3)
    expect(parseRuns('5')).toBe(5)
    for (const bad of ['0', '-1', '2.5', 'abc', '']) expect(() => parseRuns(bad), bad).toThrow('BENCH_RUNS')
  })

  it('counts only the checkout page as a booking', () => {
    expect(isCheckout('/booking')).toBe(true)
    expect(isCheckout('/booking/')).toBe(true)
    for (const other of ['/', '/bookings', '/booking-help', '/dev/booking']) expect(isCheckout(other), other).toBe(false)
  })

  it('clips long tool output and says so, so the model knows it saw only part', () => {
    expect(clip('abc', 5)).toBe('abc')
    expect(clip('abcdefgh', 5)).toBe('abcde\n[truncated: 3 more characters]')
  })
})
