import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { A2uiSurface } from '~/a2ui'
import type { ActionPayload } from '@a2ui/web_core'
import { createPageSession, type ActionResponse, type PageSessionOptions } from '~/a2ui/page/page-session'
import { PERSONA_SURFACES, standardPage } from '../../server/a2ui/fixtures'
import { buildPageData } from '../../server/a2ui/page-data'

const composed = () => PERSONA_SURFACES['family-de']().messages
const standard = () => {
  const data = buildPageData({ hotelId: 'uai-mallorca-family', locale: 'de-DE', signals: ['Ihre Suche: 2 Erwachsene'] })
  return standardPage(data, 'family').messages
}
const quoteUpdate = (roomName: string) => ({ version: '1.0', updateDataModel: { surfaceId: 'page', path: '/quote/roomName', value: roomName } })

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function setup(overrides: Partial<PageSessionOptions> = {}) {
  const posted: unknown[] = []
  const client: ActionPayload[] = []
  const errors: Array<string | undefined> = []
  const applied: string[] = []
  const session = createPageSession({
    post: async (body) => {
      posted.push(body)
      return { handled: true, messages: [quoteUpdate('Server room')] }
    },
    onClientAction: a => void client.push(a),
    onError: (_, m) => void errors.push(m),
    onApplied: a => void applied.push(a.name),
    ...overrides
  })
  const fire = (name: string, context: Record<string, unknown> = {}) =>
    session.surface.value!.dispatchAction({ event: { name, context } }, 'src')
  return { session, posted, client, errors, applied, fire }
}

const flush = () => new Promise(r => setTimeout(r, 0))

describe('page session', () => {
  it('sends server actions as A2UI action messages and applies the answer', async () => {
    const { session, posted, applied, fire } = setup()
    session.show(standard())
    await fire('selectRoom', { roomId: 'x' })
    await flush()
    expect(posted).toEqual([{ version: '1.0', action: expect.objectContaining({ name: 'selectRoom', surfaceId: 'page', context: { roomId: 'x' } }) }])
    expect(session.surface.value!.dataModel.get('/quote/roomName')).toBe('Server room')
    expect(applied).toEqual(['selectRoom'])
  })

  it('handles page events in the client, and events the server leaves to it', async () => {
    const posted: unknown[] = []
    const { session, client, fire } = setup({ post: async body => (posted.push(body), { handled: false, messages: [] }) })
    session.show(standard())
    await fire('scrollTo', { section: 'rooms' })
    await fire('startBooking', {})
    await fire('viewOffer', { offerId: 'o' })
    await flush()
    expect(posted).toHaveLength(1) // viewOffer asks the server first
    expect(client.map(a => a.name)).toEqual(['scrollTo', 'startBooking', 'viewOffer'])
  })

  it('swaps in the composed page only while the visitor has not acted', async () => {
    const first = setup()
    first.session.show(standard())
    expect(first.session.offer(composed())).toBe(true)
    expect(first.session.surface.value!.dataModel.get('/personalization/ai')).toBe(true)

    const second = setup()
    second.session.show(standard())
    second.session.markInteracted()
    expect(second.session.offer(composed())).toBe(false)
    expect(second.session.surface.value!.dataModel.get('/personalization/ai')).toBe(false)
  })

  it('counts an action as interaction', async () => {
    const { session, fire } = setup()
    session.show(standard())
    await fire('scrollTo', { section: 'rooms' })
    expect(session.offer(composed())).toBe(false)
  })

  it('reports a rejected action with the server message, and changes nothing', async () => {
    const error = Object.assign(new Error('400'), { data: { data: { message: 'the chosen rate is not sold for room "x"' } } })
    const { session, errors, applied, fire } = setup({ post: async () => Promise.reject(error) })
    session.show(standard())
    const before = session.surface.value!.dataModel.get('/quote')
    await fire('selectRoom', { roomId: 'x' })
    await flush()
    expect(errors).toEqual(['the chosen rate is not sold for room "x"'])
    expect(applied).toEqual([])
    expect(session.surface.value!.dataModel.get('/quote')).toEqual(before)
  })

  it('reports a network failure with a generic message', async () => {
    const { session, errors, fire } = setup({ post: async () => Promise.reject(new TypeError('fetch failed')) })
    session.show(standard())
    await fire('searchAvailability', {})
    await flush()
    expect(errors).toEqual([undefined])
  })

  it('applies only the latest answer per action when answers arrive out of order', async () => {
    const answers = [deferred<ActionResponse>(), deferred<ActionResponse>()]
    let call = 0
    const { session, fire } = setup({ post: () => answers[call++]!.promise })
    session.show(standard())
    // dispatchAction waits for the answer, so the clicks are not awaited.
    void fire('selectRoom', { roomId: 'a' })
    void fire('selectRoom', { roomId: 'b' })
    await flush()
    answers[1]!.resolve({ handled: true, messages: [quoteUpdate('Room B')] })
    await flush()
    answers[0]!.resolve({ handled: true, messages: [quoteUpdate('Room A')] })
    await flush()
    expect(session.surface.value!.dataModel.get('/quote/roomName')).toBe('Room B')
  })

  it('drops answers for a page that was replaced or disposed', async () => {
    const answer = deferred<ActionResponse>()
    const { session, applied, fire } = setup({ post: () => answer.promise })
    session.show(standard())
    const old = session.surface.value!
    void fire('selectRoom', { roomId: 'a' })
    await flush()
    session.show(standard())
    answer.resolve({ handled: true, messages: [quoteUpdate('Late')] })
    await flush()
    expect(applied).toEqual([])
    expect(session.surface.value).not.toBe(old)
    expect(session.surface.value!.dataModel.get('/quote/roomName')).not.toBe('Late')
    session.dispose()
    expect(session.surface.value).toBeUndefined()
  })

  it('renders the new page after a swap (standard → composed → standard)', async () => {
    const { session } = setup()
    session.show(standard())
    const Page = defineComponent(() => () => session.surface.value ? h(A2uiSurface, { surface: session.surface.value }) : null)
    const w = await mountSuspended(Page)
    const headline = () => w.find('[data-a2ui-type="HotelHero"] h1').text()
    const before = headline()
    session.offer(composed())
    await flushPromises()
    expect(headline()).not.toBe(before)
    session.show(standard())
    await flushPromises()
    expect(headline()).toBe(before)
    // No personalisation notice on either page, for now.
    expect(w.find('[data-a2ui-type="PersonalizationNotice"]').exists()).toBe(false)
    w.unmount()
  })

  it('applies answers in click order: a late search answer does not undo a later Book', async () => {
    const answers = [deferred<ActionResponse>(), deferred<ActionResponse>()]
    let call = 0
    const { session } = setup({ post: () => answers[call++]!.promise })
    session.show(standard())
    const fire = (name: string) => void session.surface.value!.dispatchAction({ event: { name, context: {} } }, 'src')
    fire('searchAvailability')
    fire('selectRoom')
    await flush()
    answers[1]!.resolve({ handled: true, messages: [quoteUpdate('Clicked room')] })
    await flush()
    answers[0]!.resolve({ handled: true, messages: [quoteUpdate('Search default')] })
    await flush()
    expect(session.surface.value!.dataModel.get('/quote/roomName')).toBe('Clicked room')
  })

  describe('calls from the visitor\'s agent (WebMCP)', () => {
    it('go through the same round trip, update the page, and resolve with the output', async () => {
      const posted: unknown[] = []
      const { session } = setup({ post: async body => (posted.push(body), { handled: true, messages: [quoteUpdate('Agent room')], output: { quote: 'q' } }) })
      session.show(standard())
      await expect(session.call('selectRoom', { roomId: 'x' })).resolves.toEqual({ quote: 'q' })
      expect(posted).toEqual([{ version: '1.0', caller: 'webmcp', action: expect.objectContaining({ name: 'selectRoom', surfaceId: 'page', sourceComponentId: 'webmcp', context: { roomId: 'x' } }) }])
      expect(session.surface.value!.dataModel.get('/quote/roomName')).toBe('Agent room')
      // The agent acted for the visitor: no swap under it.
      expect(session.offer(composed())).toBe(false)
    })

    it('reject with the server message, and for events only the page handles', async () => {
      const error = Object.assign(new Error('400'), { data: { data: { message: 'invalid selectRoom' } } })
      const { session, errors } = setup({ post: async () => Promise.reject(error) })
      await expect(session.call('selectRoom', {})).rejects.toThrow(/no page/)
      session.show(standard())
      await expect(session.call('selectRoom', {})).rejects.toThrow('invalid selectRoom')
      expect(errors).toEqual([]) // the agent gets the error, the visitor no toast
      await expect(session.call('startBooking', {})).rejects.toThrow(/not available/)
    })

    it('reject when a later action outdated the answer', async () => {
      const answers = [deferred<ActionResponse>(), deferred<ActionResponse>()]
      let call = 0
      const { session } = setup({ post: () => answers[call++]!.promise })
      session.show(standard())
      const first = session.call('selectRoom', { roomId: 'a' })
      void session.call('selectRoom', { roomId: 'b' })
      answers[1]!.resolve({ handled: true, messages: [quoteUpdate('B')] })
      answers[0]!.resolve({ handled: true, messages: [quoteUpdate('A')] })
      await expect(first).rejects.toThrow(/outdated/)
    })

    it('settle when the page is replaced, and resolve once the page is updated even if a listener throws', async () => {
      const answer = deferred<ActionResponse>()
      const replaced = setup({ post: () => answer.promise })
      replaced.session.show(standard())
      const pending = replaced.session.call('selectRoom', {})
      replaced.session.show(standard())
      answer.resolve({ handled: true, messages: [] })
      await expect(pending).rejects.toThrow(/outdated/)

      const { session } = setup({
        post: async () => ({ handled: true, messages: [quoteUpdate('Agent')], output: 'ok' }),
        onApplied: () => {
          throw new Error('listener')
        }
      })
      session.show(standard())
      await expect(session.call('selectRoom', {})).resolves.toBe('ok')
    })

    it('can be undone by the visitor, restoring what the page showed before', async () => {
      const { session } = setup({ post: async () => ({ handled: true, messages: [quoteUpdate('Agent room'), { version: '1.0', updateDataModel: { surfaceId: 'page', path: '/choice' } }] }) })
      session.show(standard())
      const model = session.surface.value!.dataModel
      const before = { quote: structuredClone(model.get('/quote')), choice: structuredClone(model.get('/choice')) }
      expect(session.agentChange.value).toBeUndefined()
      await session.call('selectRoom', { roomId: 'x' })
      expect(session.agentChange.value?.action).toBe('selectRoom')
      expect(model.get('/quote/roomName')).toBe('Agent room')

      expect(session.agentChange.value!.undo()).toBe(true)
      expect(model.get('/quote')).toEqual(before.quote)
      expect(model.get('/choice')).toEqual(before.choice)
      expect(session.agentChange.value).toBeUndefined()
    })

    it('cannot be undone once the visitor acted after it, or the page changed', async () => {
      const { session, fire } = setup({ post: async () => ({ handled: true, messages: [quoteUpdate('Agent room')] }) })
      session.show(standard())
      await session.call('selectRoom', { roomId: 'x' })
      const change = session.agentChange.value!
      await fire('selectRoom', { roomId: 'y' })
      await flush()
      expect(session.agentChange.value).toBeUndefined()
      expect(change.undo()).toBe(false)

      await session.call('selectRoom', { roomId: 'x' })
      const stale = session.agentChange.value!
      session.show(standard())
      expect(session.agentChange.value).toBeUndefined()
      expect(stale.undo()).toBe(false)
    })

    it('offers no undo when a newer action started before the agent\'s answer arrived', async () => {
      const answers = [deferred<ActionResponse>(), deferred<ActionResponse>()]
      let call = 0
      const { session, fire } = setup({ post: () => answers[call++]!.promise })
      session.show(standard())
      const agent = session.call('selectRoom', { roomId: 'x' })
      const click = fire('compareRooms', {})
      answers[0]!.resolve({ handled: true, messages: [quoteUpdate('Agent room')] })
      await expect(agent).resolves.toBeUndefined()
      expect(session.agentChange.value).toBeUndefined()
      answers[1]!.resolve({ handled: true, messages: [] })
      await click
    })

    it('cannot be undone after the session is disposed', async () => {
      const { session } = setup()
      session.show(standard())
      await session.call('selectRoom', { roomId: 'x' })
      const change = session.agentChange.value!
      session.dispose()
      expect(session.agentChange.value).toBeUndefined()
      expect(change.undo()).toBe(false)
    })

    it('offers no undo for an answer that is not only page data updates', async () => {
      // Re-sends a component the page already has: valid, but not a data update.
      const page = standard()[0] as { createSurface: { components: unknown[] } }
      const other = { version: '1.0', updateComponents: { surfaceId: 'page', components: page.createSurface.components.slice(0, 1) } }
      const { session } = setup({ post: async () => ({ handled: true, messages: [quoteUpdate('Agent room'), other] }) })
      session.show(standard())
      await session.call('selectRoom', { roomId: 'x' })
      expect(session.surface.value!.dataModel.get('/quote/roomName')).toBe('Agent room')
      expect(session.agentChange.value).toBeUndefined()
    })

    it('still applies the agent\'s change when what it replaces cannot be copied, without an undo', async () => {
      const currency = { version: '1.0', updateDataModel: { surfaceId: 'page', path: '/meta/currency', value: 'USD' } }
      const { session } = setup({ post: async () => ({ handled: true, messages: [currency], output: 'ok' }) })
      session.show(standard())
      expect(session.surface.value!.dataModel.get('/meta/currency')).toBeDefined()
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.stubGlobal('structuredClone', () => {
        throw new DOMException('not cloneable', 'DataCloneError')
      })
      try {
        await expect(session.call('selectRoom', { roomId: 'x' })).resolves.toBe('ok')
        expect(error).toHaveBeenCalledWith('[page] no undo for selectRoom', expect.any(DOMException))
      } finally {
        vi.unstubAllGlobals()
        error.mockRestore()
      }
      expect(session.surface.value!.dataModel.get('/meta/currency')).toBe('USD')
      expect(session.agentChange.value).toBeUndefined()
    })

    it('still fails the agent\'s call when its answer cannot be applied', async () => {
      const unknownSurface = { version: '1.0', updateDataModel: { surfaceId: 'other', path: '/x', value: 1 } }
      const { session } = setup({ post: async () => ({ handled: true, messages: [unknownSurface] }) })
      session.show(standard())
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      try {
        await expect(session.call('selectRoom', {})).rejects.toThrow('selectRoom could not be applied')
      } finally {
        error.mockRestore()
      }
      expect(session.agentChange.value).toBeUndefined()
    })

    it('a click alone offers no undo', async () => {
      const { session, fire } = setup()
      session.show(standard())
      await fire('selectRoom', { roomId: 'x' })
      await flush()
      expect(session.agentChange.value).toBeUndefined()
    })
  })

  it('refuses messages without a page surface, keeping the current page', () => {
    const onError = vi.fn()
    const { session } = setup({ onError })
    session.show(standard())
    const current = session.surface.value
    expect(() => session.show([])).toThrow(/page/)
    expect(session.surface.value).toBe(current)
  })
})
