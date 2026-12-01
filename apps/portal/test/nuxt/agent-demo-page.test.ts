import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import AgentDemo from '~/pages/dev/agent-demo.vue'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { BOOKING_ACTIONS } from '../../server/actions/booking'

// The demo agent books on the real booking page: every step through its
// WebMCP tools, and the booking only once the visitor clicks Continue.

const STAY = { checkIn: '2027-08-10', checkOut: '2027-08-14', adults: 2, children: [] }
const QUOTE = { roomId: 'double', roomName: 'Double', ratePlanId: 'flex', ratePlanName: 'Flexible', board: 'RO', nights: 4, totalCents: 90_000, freeCancellation: true, stay: STAY }
const ROOMS = [
  { id: 'suite', name: 'Suite', fromTotal: { amount: 2000, currency: 'EUR', nights: 4 } },
  { id: 'double', name: 'Double', fromTotal: { amount: 900, currency: 'EUR', nights: 4 } }
]

const page = PERSONA_SURFACES['family-de']()
registerEndpoint('/api/a2ui/page', () => ({ messages: page.messages }))
registerEndpoint('/api/a2ui/tools', () => BOOKING_ACTIONS.describe())
// One answer for every action (search and select read the parts they need).
let posts = 0
registerEndpoint('/api/a2ui/action', {
  method: 'POST',
  handler: () => {
    posts++
    return { handled: true, messages: [{ version: '1.0', updateDataModel: { surfaceId: 'page', path: '/quote', value: QUOTE } }], output: { hotel: 'H', booking: STAY, rooms: ROOMS, quote: QUOTE } }
  }
})

const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateTo)

class NoStream {
  addEventListener() {}
  close() {}
}
beforeAll(() => vi.stubGlobal('EventSource', NoStream))
afterAll(() => vi.unstubAllGlobals())

const part = (name: string) => document.body.querySelector<HTMLElement>(`[data-part="${name}"]`)
const status = (tool: string) => document.body.querySelector(`[data-step="${tool}"]`)?.getAttribute('data-status')

describe('agent demo page', () => {
  it('books through the page\'s tools, waiting for the visitor\'s click', async () => {
    const demo = await mountSuspended(AgentDemo, { attachTo: document.body })
    await flushPromises()
    await vi.waitFor(() => expect(part('demo-run')!.hasAttribute('disabled')).toBe(false))
    part('demo-run')!.click()
    // start_booking is 'running' before its own select_room answers: wait for the dialog.
    await vi.waitFor(() => expect(part('agent-confirm-button')).not.toBeNull())
    // search_availability, select_room, and start_booking's own select_room.
    expect(posts).toBe(3)
    expect(status('search_availability')).toBe('done')
    expect(status('select_room')).toBe('done')
    expect(document.body.querySelector('[data-step="search_availability"]')!.textContent).toContain('cheapest: Double')
    expect(status('start_booking')).toBe('running')
    expect(part('agent-undo')).not.toBeNull()
    expect(navigateTo).not.toHaveBeenCalled()

    part('agent-confirm-button')!.click()
    await vi.waitFor(() => expect(status('start_booking')).toBe('done'))
    expect(navigateTo).toHaveBeenCalledWith('/booking')
    demo.unmount()
    expect((document as { modelContext?: unknown }).modelContext).toBeUndefined()
  })

  it('is not found when the persona switcher is off (kept out of production)', async () => {
    const config = useRuntimeConfig().public
    const was = config.personaSwitcher
    config.personaSwitcher = false
    try {
      // Nuxt takes the fatal error and shows its error page instead of the demo.
      const demo = await mountSuspended(AgentDemo)
      expect(useError().value).toMatchObject({ statusCode: 404, fatal: true })
      expect(demo.find('[data-part="demo-agent"]').exists()).toBe(false)
      expect((document as { modelContext?: unknown }).modelContext).toBeUndefined()
      demo.unmount()
    } finally {
      config.personaSwitcher = was
      await clearError()
    }
  })

  it('leaves a browser\'s own WebMCP to the visitor\'s agent', async () => {
    const native = { registerTool: vi.fn() }
    const doc = document as { modelContext?: unknown }
    doc.modelContext = native
    try {
      const demo = await mountSuspended(AgentDemo, { attachTo: document.body })
      await flushPromises()
      await vi.waitFor(() => expect(native.registerTool).toHaveBeenCalled())
      expect(doc.modelContext).toBe(native)
      expect(part('demo-agent')!.textContent).toContain('Your browser has WebMCP')
      expect(part('demo-run')).toBeNull()
      demo.unmount()
      expect(doc.modelContext).toBe(native)
    } finally {
      delete doc.modelContext
    }
  })
})
