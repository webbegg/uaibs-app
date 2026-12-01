import { jsonSchema, tool } from 'ai'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { BOOKING_ACTIONS } from '../../server/actions/booking'
import { pickDriver, planEnv, sessionError, tally, toMcpTools } from '../eval/bench-drivers'

describe('agent benchmark drivers', () => {
  it('uses the API with a key, and the local Claude Code login without one', () => {
    expect(pickDriver({ ANTHROPIC_API_KEY: 'k' })).toEqual({ kind: 'api', key: 'k' })
    expect(pickDriver({ NUXT_ANTHROPIC_API_KEY: 'n' })).toEqual({ kind: 'api', key: 'n' })
    expect(pickDriver({})).toEqual({ kind: 'claude-code' })
    expect(pickDriver({ ANTHROPIC_API_KEY: 'k', BENCH_DRIVER: 'claude-code' })).toEqual({ kind: 'claude-code' })
    expect(() => pickDriver({ BENCH_DRIVER: 'api' })).toThrow('needs ANTHROPIC_API_KEY')
    expect(() => pickDriver({ BENCH_DRIVER: 'gpt' })).toThrow('BENCH_DRIVER')
  })

  it('gives Claude Code no key or other paid backend, only the login', () => {
    const env = planEnv({
      PATH: '/bin', HOME: '/home/me', CLAUDE_CODE_OAUTH_TOKEN: 'plan',
      ANTHROPIC_API_KEY: 'k', NUXT_ANTHROPIC_API_KEY: 'n', ANTHROPIC_AUTH_TOKEN: 't', ANTHROPIC_BASE_URL: 'https://proxy',
      ANTHROPIC_FOUNDRY_API_KEY: 'f', ANTHROPIC_AWS_API_KEY: 'a', CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_USE_VERTEX: '1'
    })
    expect(env).toEqual({ PATH: '/bin', HOME: '/home/me', CLAUDE_CODE_OAUTH_TOKEN: 'plan', CLAUDE_AGENT_SDK_CLIENT_APP: 'uaibs-app-agent-benchmark/1' })
  })

  it('names why a Claude Code session failed, and lets turn limits through', () => {
    expect(sessionError({ type: 'system', subtype: 'init', apiKeySource: 'none' })).toBeUndefined()
    expect(sessionError({ type: 'system', subtype: 'init', apiKeySource: '/login managed key' })).toBe('Claude Code would bill /login managed key, not your plan: sign in with `claude` and your plan')
    expect(sessionError({ type: 'assistant', error: 'authentication_failed' })).toBe('Claude Code: authentication_failed')
    expect(sessionError({ type: 'assistant', error: 'rate_limit' })).toBe('Claude Code: rate_limit')
    expect(sessionError({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in' })).toBe('Claude Code: success: Not logged in')
    expect(sessionError({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['boom', 'bang'] })).toBe('Claude Code: error_during_execution: boom; bang')
    // Running out of turns is a failed booking, not a broken run.
    expect(sessionError({ type: 'result', subtype: 'error_max_turns', is_error: true, errors: [] })).toBeUndefined()
    expect(sessionError({ type: 'result', subtype: 'success', is_error: false, result: 'done' })).toBeUndefined()
    expect(sessionError({ type: 'assistant' })).toBeUndefined()
  })

  // Recorded from a real session: streamed frames carry one block and partial
  // usage each, so only the result's usage is the session total.
  it('takes tokens from the result and counts each benchmark tool call once', () => {
    const frame = (id: string, content: object[]) => ({ type: 'assistant', message: { id, content, usage: { input_tokens: 2, output_tokens: 8 } } })
    const calls = tally([
      { type: 'system', subtype: 'init', apiKeySource: 'none' },
      frame('m1', [{ type: 'tool_use', id: 't1', name: 'mcp__bench__getPageContext' }]),
      { type: 'user' },
      frame('m2', [{ type: 'thinking' }]),
      frame('m2', [{ type: 'tool_use', id: 't2', name: 'mcp__bench__selectRoom' }]),
      frame('m2', [{ type: 'tool_use', id: 't2', name: 'mcp__bench__selectRoom' }]),
      frame('m3', [{ type: 'tool_use', id: 't3', name: 'ToolSearch' }]),
      frame('m4', [{ type: 'text' }]),
      { type: 'result', subtype: 'success', is_error: false, usage: { input_tokens: 6, output_tokens: 243, cache_read_input_tokens: 2991, cache_creation_input_tokens: 1700 } }
    ], 'bench')
    expect(calls).toEqual({ toolCalls: 2, inputTokens: 4697, outputTokens: 243 })
    expect(tally([frame('m1', [{ type: 'text' }])], 'bench')).toEqual({ toolCalls: 0, inputTokens: 0, outputTokens: 0 })
  })

  it('serves the AI SDK tools to Claude Code as MCP tools', async () => {
    const execute = vi.fn(async (input: { roomId: string }) => ({ quote: { roomId: input.roomId } }))
    const [def] = toMcpTools({
      select_room: tool({
        description: 'Selects a room',
        inputSchema: jsonSchema<{ roomId: string }>({ type: 'object', properties: { roomId: { type: 'string' } }, required: ['roomId'] }),
        execute
      })
    })
    expect(def).toMatchObject({ name: 'select_room', description: 'Selects a room' })
    expect(Object.keys(def!.inputSchema)).toEqual(['roomId'])
    const result = await def!.handler({ roomId: 'double' }, {})
    expect(execute).toHaveBeenCalledWith({ roomId: 'double' }, expect.anything())
    expect(result).toEqual({ content: [{ type: 'text', text: '{"quote":{"roomId":"double"}}' }] })
  })

  it('passes text output through as is', async () => {
    const [def] = toMcpTools({
      read_page: tool({ description: 'Reads', inputSchema: jsonSchema({ type: 'object', properties: {} }), execute: async () => '- button "Search"' })
    })
    expect(Object.keys(def!.inputSchema)).toEqual([])
    expect(await def!.handler({}, {})).toEqual({ content: [{ type: 'text', text: '- button "Search"' }] })
  })

  // The page tools are the booking actions' JSON Schemas (z.toJSONSchema); the
  // page validates each input again, so the MCP shape only has to admit them.
  it('converts every booking action schema and admits its valid input', () => {
    const specs = BOOKING_ACTIONS.describe()
    const defs = toMcpTools(Object.fromEntries(specs.map(s => [s.name, tool({
      description: s.description,
      inputSchema: jsonSchema(s.inputSchema as Parameters<typeof jsonSchema>[0]),
      execute: async () => 'ok'
    })])))
    expect(defs.map(d => d.name)).toEqual(specs.map(s => s.name))
    const selectRoom = z.object(defs.find(d => d.name === 'selectRoom')!.inputSchema)
    const booking = { checkIn: '2027-03-01', checkOut: '2027-03-03', adults: 2, children: [] }
    expect(selectRoom.safeParse({ roomId: 'double', booking, choice: { ratePlanId: 'flex', board: 'RO' } }).success).toBe(true)
    expect(selectRoom.safeParse({ roomId: 'double', booking, choice: {} }).success).toBe(true)
    expect(selectRoom.safeParse({ roomId: 'double' }).success).toBe(false)
  })
})
