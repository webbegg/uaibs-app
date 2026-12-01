import { jsonSchema, tool } from 'ai'
import { describe, expect, it, vi } from 'vitest'
import { pickDriver, sumUsage, toMcpTools } from '../eval/bench-drivers'

describe('agent benchmark drivers', () => {
  it('uses the API with a key, and the local Claude Code login without one', () => {
    expect(pickDriver({ ANTHROPIC_API_KEY: 'k' })).toEqual({ kind: 'api', key: 'k' })
    expect(pickDriver({ NUXT_ANTHROPIC_API_KEY: 'n' })).toEqual({ kind: 'api', key: 'n' })
    expect(pickDriver({})).toEqual({ kind: 'claude-code' })
    expect(pickDriver({ ANTHROPIC_API_KEY: 'k', BENCH_DRIVER: 'claude-code' })).toEqual({ kind: 'claude-code' })
    expect(() => pickDriver({ BENCH_DRIVER: 'api' })).toThrow('needs ANTHROPIC_API_KEY')
    expect(() => pickDriver({ BENCH_DRIVER: 'gpt' })).toThrow('BENCH_DRIVER')
  })

  it('counts each model turn once, input including cached tokens', () => {
    const turn = (id: string, input: number, output: number, cacheRead = 0, cacheWrite = 0) => ({
      type: 'assistant' as const,
      message: { id, usage: { input_tokens: input, output_tokens: output, cache_read_input_tokens: cacheRead, cache_creation_input_tokens: cacheWrite } }
    })
    // A turn streams one message per content block, all with the same id and usage.
    expect(sumUsage([turn('a', 10, 5, 100, 50), turn('a', 10, 5, 100, 50), { type: 'user' as const }, turn('b', 20, 7)]))
      .toEqual({ inputTokens: 180, outputTokens: 12 })
  })

  it('serves the AI SDK tools to Claude Code as MCP tools, counting the calls', async () => {
    const execute = vi.fn(async (input: { roomId: string }) => ({ quote: { roomId: input.roomId } }))
    const calls: string[] = []
    const [def] = toMcpTools({
      select_room: tool({
        description: 'Selects a room',
        inputSchema: jsonSchema<{ roomId: string }>({ type: 'object', properties: { roomId: { type: 'string' } }, required: ['roomId'] }),
        execute
      })
    }, name => calls.push(name))
    expect(def).toMatchObject({ name: 'select_room', description: 'Selects a room' })
    expect(Object.keys(def!.inputSchema)).toEqual(['roomId'])
    const result = await def!.handler({ roomId: 'double' }, {})
    expect(execute).toHaveBeenCalledWith({ roomId: 'double' }, expect.anything())
    expect(result).toEqual({ content: [{ type: 'text', text: '{"quote":{"roomId":"double"}}' }] })
    expect(calls).toEqual(['select_room'])
  })

  it('passes text output through as is', async () => {
    const [def] = toMcpTools({
      read_page: tool({ description: 'Reads', inputSchema: jsonSchema({ type: 'object', properties: {} }), execute: async () => '- button "Search"' })
    }, () => {})
    expect(Object.keys(def!.inputSchema)).toEqual([])
    expect(await def!.handler({}, {})).toEqual({ content: [{ type: 'text', text: '- button "Search"' }] })
  })
})
