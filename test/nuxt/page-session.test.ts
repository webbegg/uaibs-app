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
    await fire('optOutPersonalization')
    await fire('viewOffer', { offerId: 'o' })
    await flush()
    expect(posted).toHaveLength(1) // viewOffer asks the server first
    expect(client.map(a => a.name)).toEqual(['scrollTo', 'startBooking', 'optOutPersonalization', 'viewOffer'])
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

  it('renders the new page after a swap, notice included (standard → composed → standard)', async () => {
    const { session } = setup()
    session.show(standard())
    const Page = defineComponent(() => () => session.surface.value ? h(A2uiSurface, { surface: session.surface.value }) : null)
    const w = await mountSuspended(Page)
    const notice = () => w.find('[data-a2ui-type="PersonalizationNotice"]').text()
    expect(notice()).not.toContain('KI')
    session.offer(composed())
    await flushPromises()
    expect(notice()).toContain('Diese Seite wurde mit KI zusammengestellt')
    expect(notice()).toContain('Standardseite anzeigen')
    session.show(standard())
    await flushPromises()
    expect(notice()).not.toContain('KI')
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

  it('refuses messages without a page surface, keeping the current page', () => {
    const onError = vi.fn()
    const { session } = setup({ onError })
    session.show(standard())
    const current = session.surface.value
    expect(() => session.show([])).toThrow(/page/)
    expect(session.surface.value).toBe(current)
  })
})
