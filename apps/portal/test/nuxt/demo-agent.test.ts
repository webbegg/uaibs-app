import { describe, expect, it, vi } from 'vitest'
import { createDemoAgent, createDemoModelContext } from '../../app/webmcp/demo-agent'
import type { ModelContextTool } from '../../app/webmcp/adapter'

const STAY = { checkIn: '2027-08-10', checkOut: '2027-08-14', adults: 2, children: [] }
const ROOMS = [
  { id: 'suite', name: 'Suite', fromTotal: { amount: 2000, currency: 'EUR', nights: 4 } },
  { id: 'double', name: 'Double', fromTotal: { amount: 900, currency: 'EUR', nights: 4 } },
  { id: 'gone', name: 'Sold out' }
]

function tools(overrides: Record<string, (input: Record<string, unknown>) => Promise<unknown>> = {}) {
  const calls: Array<[string, unknown]> = []
  const mc = createDemoModelContext()
  const run: Record<string, (input: Record<string, unknown>) => Promise<unknown>> = {
    get_page_context: async () => ({ booking: STAY, rooms: [] }),
    search_availability: async () => ({ hotel: 'H', booking: STAY, rooms: ROOMS }),
    select_room: async () => ({ quote: { roomName: 'Double', totalCents: 90000 } }),
    start_booking: async () => ({ started: true }),
    ...overrides
  }
  for (const [name, execute] of Object.entries(run)) {
    void mc.registerTool({ name, execute: (input: Record<string, unknown>) => {
      calls.push([name, input])
      return execute(input)
    } } as ModelContextTool)
  }
  return { mc, calls }
}

describe('demo agent', () => {
  it('collects registered tools and drops them when their signal aborts', () => {
    const mc = createDemoModelContext()
    const ctl = new AbortController()
    void mc.registerTool({ name: 'a' } as ModelContextTool, { signal: ctl.signal })
    expect([...mc.tools.value.keys()]).toEqual(['a'])
    ctl.abort()
    expect(mc.tools.value.size).toBe(0)
  })

  it('reads the page, searches, picks the cheapest available room and asks to book it', async () => {
    const { mc, calls } = tools()
    const agent = createDemoAgent(mc)
    while (await agent.next());
    expect(calls.map(([name]) => name)).toEqual(['get_page_context', 'search_availability', 'select_room', 'start_booking'])
    expect(calls[1]![1]).toEqual({ booking: STAY })
    expect(calls[2]![1]).toEqual({ roomId: 'double', booking: STAY })
    expect(calls[3]![1]).toEqual({ roomId: 'double', booking: STAY })
    expect(agent.steps.value.map(s => s.status)).toEqual(['done', 'done', 'done', 'done'])
    expect(await agent.next()).toBe(false)
  })

  it('stops at a failed step and reports the error', async () => {
    const { mc, calls } = tools({ select_room: () => Promise.reject(new Error('room "double" is not available')) })
    const agent = createDemoAgent(mc)
    while (await agent.next());
    expect(calls.map(([name]) => name)).toEqual(['get_page_context', 'search_availability', 'select_room'])
    expect(agent.steps.value[2]).toMatchObject({ status: 'failed', detail: 'room "double" is not available' })
    expect(agent.steps.value[3]!.status).toBe('pending')
  })

  it('stops before choosing a room when the search finds none available', async () => {
    const { mc, calls } = tools({ search_availability: async () => ({ hotel: 'H', booking: STAY, rooms: [{ id: 'gone', name: 'Sold out' }] }) })
    const agent = createDemoAgent(mc)
    while (await agent.next());
    expect(calls.map(([name]) => name)).toEqual(['get_page_context', 'search_availability'])
    expect(agent.steps.value.map(s => s.status)).toEqual(['done', 'done', 'failed', 'pending'])
    expect(agent.steps.value[2]!.detail).toBe('no room is available for this stay')
  })

  it('fails a step whose tool the page has not registered', async () => {
    const mc = createDemoModelContext()
    const agent = createDemoAgent(mc)
    expect(await agent.next()).toBe(false)
    expect(agent.steps.value[0]).toMatchObject({ status: 'failed', detail: 'the page has no get_page_context tool' })
  })

  it('runs one step at a time', async () => {
    const pending = vi.fn(() => new Promise(() => {}))
    const { mc } = tools({ get_page_context: pending })
    const agent = createDemoAgent(mc)
    void agent.next()
    expect(agent.running.value).toBe(true)
    expect(await agent.next()).toBe(false)
    expect(pending).toHaveBeenCalledTimes(1)
  })
})
