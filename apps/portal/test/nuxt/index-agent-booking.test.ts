import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import type { ModelContext, ModelContextTool } from '#webmcp/adapter'
import IndexPage from '#storefront-ui/pages/index.vue'
import { BOOKING_ACTIONS, PERSONA_SURFACES } from '@uai/storefront'

// The booking page with a stand-in WebMCP agent: start_booking needs the visitor's click.

const QUOTE = { roomId: 'mallorca-family-suite', roomName: 'Family Suite', ratePlanId: 'flex', ratePlanName: 'Flexible', board: 'HB', nights: 4, totalCents: 123_400, freeCancellation: true, stay: { checkIn: '2027-08-10', checkOut: '2027-08-14', adults: 2, children: [] } }
const INPUT = { roomId: QUOTE.roomId, booking: QUOTE.stay }

registerEndpoint('/api/a2ui/page', () => ({ messages: PERSONA_SURFACES['family-de']().messages }))
registerEndpoint('/api/a2ui/tools', () => BOOKING_ACTIONS.describe())
const AGENT_ROOM = 'Agent Pick Suite'
registerEndpoint('/api/a2ui/action', { method: 'POST', handler: () => ({ handled: true, messages: [{ version: '1.0', updateDataModel: { surfaceId: 'page', path: '/quote', value: { ...QUOTE, roomName: AGENT_ROOM } } }], output: { quote: QUOTE } }) })

const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateTo)

const doc = document as Document & { modelContext?: ModelContext }
const tools = new Map<string, ModelContextTool>()
const part = (name: string) => document.body.querySelector<HTMLElement>(`[data-part="${name}"]`)

class NoStream {
  addEventListener() {}
  close() {}
}

beforeAll(() => vi.stubGlobal('EventSource', NoStream))
afterAll(() => vi.unstubAllGlobals())
afterEach(() => {
  tools.clear()
  navigateTo.mockClear()
  delete doc.modelContext
})

async function mountPage() {
  doc.modelContext = { registerTool: async tool => void tools.set(tool.name, tool) }
  const page = await mountSuspended(IndexPage, { attachTo: document.body })
  await flushPromises()
  return page
}

/**
 * Lets the stand-in endpoints answer and the dialog render. Generous on purpose:
 * with every test file booting its own Nuxt environment in parallel, 30 ms was
 * not always enough on a busy machine or CI runner.
 */
const tick = () => new Promise(r => setTimeout(r, 200))

const states = new WeakMap<Promise<unknown>, unknown>()
/** The tool call, with its outcome recorded as soon as it settles. */
const track = (p: Promise<unknown>) => {
  states.set(p, 'pending')
  p.then(v => states.set(p, { v }), (e: Error) => states.set(p, { e: e.message }))
  return p
}
const settled = async (p: Promise<unknown>) => {
  await tick()
  return states.get(p)
}

describe('booking page: start_booking from the visitor\'s agent', () => {
  it('starts the booking only when the visitor clicks Continue', async () => {
    const page = await mountPage()
    const started = track(tools.get('start_booking')!.execute(INPUT))
    expect(await settled(started)).toBe('pending')
    expect(navigateTo).not.toHaveBeenCalled()
    part('agent-confirm-button')!.click()
    part('agent-confirm-button')?.click() // a second click does nothing more
    expect(await settled(started)).toEqual({ v: { started: true, quote: QUOTE } })
    expect(navigateTo).toHaveBeenCalledTimes(1)
    expect(navigateTo).toHaveBeenCalledWith('/booking')
    page.unmount()
  })

  it('fails for the agent when the visitor declines, while another booking is being confirmed, and when the page closes', async () => {
    const page = await mountPage()
    const start = tools.get('start_booking')!
    const declined = track(start.execute(INPUT))
    await tick()
    part('agent-decline')!.click()
    expect(await settled(declined)).toEqual({ e: 'the visitor declined the booking' })

    const open = track(start.execute(INPUT))
    await tick()
    // The quote in the open dialog is never swapped.
    expect(await settled(track(start.execute(INPUT)))).toEqual({ e: 'the visitor is already confirming a booking' })
    expect(await settled(open)).toBe('pending')
    page.unmount()
    expect(await settled(open)).toEqual({ e: 'the visitor declined the booking' })
    expect(navigateTo).not.toHaveBeenCalled()
  })
})

describe('booking page: what the visitor\'s agent changed', () => {
  it('can be undone by the visitor with one click', async () => {
    const page = await mountPage()
    const quote = async () => (await tools.get('get_page_context')!.execute({}) as { quote?: { roomName: string } }).quote
    const before = await quote()
    expect(part('agent-undo')).toBeNull()
    await tools.get('select_room')!.execute(INPUT)
    await tick()
    expect((await quote())?.roomName).toBe(AGENT_ROOM)
    part('agent-undo')!.click()
    await tick()
    expect(await quote()).toEqual(before)
    expect(part('agent-undo')).toBeNull()
    page.unmount()
  })

  it('ignores a second click on Undo while the pill fades out', async () => {
    const page = await mountPage()
    const errors: unknown[] = []
    const onError = (e: unknown) => void errors.push(e)
    process.on('unhandledRejection', onError)
    try {
      await tools.get('select_room')!.execute(INPUT)
      await tick()
      const undo = part('agent-undo')!
      undo.click()
      undo.click() // the leaving pill can still be clicked
      await tick()
    } finally {
      process.off('unhandledRejection', onError)
    }
    expect(errors).toEqual([])
    page.unmount()
  })

  it('declines the agent\'s pending booking when the visitor undoes its room choice', async () => {
    const page = await mountPage()
    const started = track(tools.get('start_booking')!.execute(INPUT))
    await tick()
    expect(part('agent-confirm-button')).not.toBeNull()
    part('agent-undo')!.click()
    expect(await settled(started)).toEqual({ e: 'the visitor declined the booking' })
    expect(part('agent-confirm-button')).toBeNull()
    expect(navigateTo).not.toHaveBeenCalled()
    page.unmount()
  })
})
