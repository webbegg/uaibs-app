import { describe, expect, it, vi } from 'vitest'
import { modelContextOf, registerTools, toolName, type ModelContext, type ToolSpec } from '../../app/webmcp/adapter'

const SPEC: ToolSpec = {
  name: 'searchAvailability',
  description: 'Searches this hotel for a stay.',
  inputSchema: { type: 'object', properties: {} },
  annotations: { readOnlyHint: true, consequentialHint: false, untrustedContentHint: false }
}

function fakeContext() {
  const tools: Array<{ tool: Parameters<ModelContext['registerTool']>[0], signal?: AbortSignal }> = []
  const listeners: Record<string, () => void> = {}
  const mc: ModelContext = {
    registerTool: async (tool, options) => void tools.push({ tool, signal: options?.signal }),
    addEventListener: (type, fn) => void (listeners[type] = fn as () => void)
  }
  return { mc, tools, listeners }
}

describe('WebMCP adapter', () => {
  it('finds the model context on document first, then on navigator (deprecated)', () => {
    const doc = fakeContext().mc
    const nav = fakeContext().mc
    expect(modelContextOf({ document: { modelContext: doc }, navigator: { modelContext: nav } })).toBe(doc)
    expect(modelContextOf({ document: {}, navigator: { modelContext: nav } })).toBe(nav)
    expect(modelContextOf({ document: {}, navigator: {} })).toBeUndefined()
  })

  it('names tools in snake case', () => {
    expect(toolName('searchAvailability')).toBe('search_availability')
    expect(toolName('getPageContext')).toBe('get_page_context')
  })

  it('registers each tool with its schema and hints, unregistered by the signal', async () => {
    const { mc, tools } = fakeContext()
    const ctl = new AbortController()
    await registerTools(mc, [SPEC], { run: async () => ({}), signal: ctl.signal })
    expect(tools).toHaveLength(1)
    expect(tools[0]!.tool).toMatchObject({ name: 'search_availability', title: 'Search availability', description: SPEC.description, inputSchema: SPEC.inputSchema, annotations: SPEC.annotations })
    expect(tools[0]!.signal).toBe(ctl.signal)
  })

  it('runs the action under its own name and reports the activity, even when it fails', async () => {
    const { mc, tools } = fakeContext()
    const run = vi.fn(async (name: string, input: unknown) => ({ name, input }))
    const activity: boolean[] = []
    await registerTools(mc, [SPEC], { run, signal: new AbortController().signal, onActivity: on => activity.push(on) })
    await expect(tools[0]!.tool.execute({ booking: 1 })).resolves.toEqual({ name: 'searchAvailability', input: { booking: 1 } })
    run.mockRejectedValueOnce(new Error('bad'))
    await expect(tools[0]!.tool.execute({})).rejects.toThrow('bad')
    expect(activity).toEqual([true, false, true, false])
  })

  it('still registers the tools when the browser has no usable toolactivated event', async () => {
    const { mc, tools } = fakeContext()
    mc.addEventListener = () => {
      throw new TypeError('options not supported')
    }
    await registerTools(mc, [SPEC], { run: async () => ({}), signal: new AbortController().signal })
    expect(tools).toHaveLength(1)
  })

  it('shows activity when the browser says a tool was activated', async () => {
    const { mc, listeners } = fakeContext()
    const activity: boolean[] = []
    await registerTools(mc, [SPEC], { run: async () => ({}), signal: new AbortController().signal, onActivity: on => activity.push(on) })
    listeners.toolactivated!()
    expect(activity).toEqual([true])
  })
})
