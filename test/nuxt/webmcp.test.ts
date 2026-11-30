import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { createPageSession } from '~/a2ui/page/page-session'
import type { ModelContext, ModelContextTool } from '~/webmcp/adapter'
import { toolName } from '~/webmcp/adapter'
import { useWebMcp } from '~/composables/useWebMcp'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { AGENT_SKIPPED_EVENTS } from '../../server/actions/agent-coverage'
import { BOOKING_ACTIONS } from '../../server/actions/booking'
import { PAGE_EVENT_NAMES } from '../../server/composer/guardrails'

registerEndpoint('/api/a2ui/tools', () => BOOKING_ACTIONS.describe())

const doc = document as Document & { modelContext?: ModelContext }

const QUOTE = { roomId: 'r', totalCents: 75_600 }

function mountWithAgent(startBooking?: (quote: unknown) => Promise<boolean>) {
  const tools = new Map<string, ModelContextTool>()
  let signal: AbortSignal | undefined
  doc.modelContext = {
    registerTool: async (tool, options) => {
      tools.set(tool.name, tool)
      signal = options?.signal
    }
  }
  const posted: unknown[] = []
  const session = createPageSession({
    post: async body => (posted.push(body), { handled: true, messages: [], output: body.action.name === 'selectRoom' ? { quote: QUOTE } : { ok: true } }),
    onClientAction: () => {},
    onError: () => {}
  })
  session.show(PERSONA_SURFACES['family-de']().messages)
  let active: Readonly<Ref<boolean>> | undefined
  const Page = defineComponent(() => {
    active = useWebMcp(session, { startBooking }).agentActive
    return () => h('div')
  })
  return { tools, posted, session, signal: () => signal, active: () => active!.value, mount: () => mountSuspended(Page) }
}

afterEach(() => void delete doc.modelContext)

describe('useWebMcp', () => {
  it('registers the page context and the booking actions for the visitor\'s agent', async () => {
    const agent = mountWithAgent()
    const w = await agent.mount()
    await flushPromises()
    expect([...agent.tools.keys()]).toEqual(['get_page_context', 'search_availability', 'select_room', 'list_offers', 'get_room_details', 'compare_rooms', 'get_reviews'])
    expect(agent.tools.get('get_page_context')!.annotations.readOnlyHint).toBe(true)
    expect(agent.tools.get('search_availability')!.annotations.readOnlyHint).toBe(false)
    w.unmount()
    expect(agent.signal()!.aborted).toBe(true)
  })

  it('gives the page facts, and nothing from the visitor profile', async () => {
    const agent = mountWithAgent()
    const w = await agent.mount()
    await flushPromises()
    const context = await agent.tools.get('get_page_context')!.execute({}) as Record<string, unknown>
    expect(Object.keys(context)).toEqual(['meta', 'hotel', 'booking', 'rooms', 'offers', 'quote'])
    expect(JSON.stringify(context)).not.toContain('personalization')
    w.unmount()
  })

  it('runs an action like a click and shows that an agent is using the page', async () => {
    const agent = mountWithAgent()
    const w = await agent.mount()
    await flushPromises()
    const result = agent.tools.get('select_room')!.execute({ roomId: 'r' })
    await nextTick()
    expect(agent.active()).toBe(true)
    await expect(result).resolves.toEqual({ quote: QUOTE })
    expect(agent.posted).toEqual([expect.objectContaining({ caller: 'webmcp', action: expect.objectContaining({ name: 'selectRoom', context: { roomId: 'r' } }) })])
    w.unmount()
  })

  it('starts a booking only after the visitor confirms the priced choice', async () => {
    const asked: unknown[] = []
    let answer = true
    const agent = mountWithAgent(async (quote) => {
      asked.push(quote)
      return answer
    })
    const w = await agent.mount()
    await flushPromises()
    const start = agent.tools.get('start_booking')!
    expect(start.annotations).toEqual({ readOnlyHint: false, consequentialHint: true, untrustedContentHint: false })
    expect(start.inputSchema).toEqual(agent.tools.get('select_room')!.inputSchema)

    const input = { roomId: 'r', booking: { checkIn: '2027-08-10', checkOut: '2027-08-14', adults: 2, children: [] } }
    await expect(start.execute(input)).resolves.toEqual({ started: true, quote: QUOTE })
    // Priced on the server first (like choosing the room), then shown to the visitor.
    expect(agent.posted).toEqual([expect.objectContaining({ action: expect.objectContaining({ name: 'selectRoom', context: input }) })])
    expect(asked).toEqual([QUOTE])

    answer = false
    await expect(start.execute(input)).rejects.toThrow(/declined/)
    w.unmount()
  })

  it('lets an agent do whatever a visitor can do on the page, or says why not', async () => {
    const agent = mountWithAgent(async () => true)
    const w = await agent.mount()
    await flushPromises()
    const uncovered = PAGE_EVENT_NAMES.filter(name => !agent.tools.has(toolName(name)) && !Object.hasOwn(AGENT_SKIPPED_EVENTS, name))
    expect(uncovered).toEqual([])
    // A skipped event must still be a page event, and must not also be a tool.
    for (const name of Object.keys(AGENT_SKIPPED_EVENTS)) {
      expect(PAGE_EVENT_NAMES).toContain(name)
      expect(agent.tools.has(toolName(name))).toBe(false)
    }
    w.unmount()
  })

  it('offers no start_booking when the page cannot ask the visitor', async () => {
    const agent = mountWithAgent()
    const w = await agent.mount()
    await flushPromises()
    expect(agent.tools.has('start_booking')).toBe(false)
    w.unmount()
  })

  it('does nothing in a browser without WebMCP', async () => {
    const agent = mountWithAgent()
    delete doc.modelContext
    const w = await agent.mount()
    await flushPromises()
    expect(agent.tools.size).toBe(0)
    w.unmount()
  })
})
