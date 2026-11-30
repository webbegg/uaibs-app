import { describe, expect, it } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'
import { ExpressDecompiler } from '@a2ui/agent'
import { composePage as compose, type ComposeOptions } from '../../server/composer/compose'
import { createSingleFlight } from '../../server/composer/single-flight'
import { createStoredPageCache } from '../../server/composer/page-cache'
import { createStoredRateLimiter } from '../../server/composer/rate-limit'
import type { KeyValueStore } from '../../server/composer/store'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { getPersona, type PersonaId } from '../../server/mocks/personas'
import { hotelCatalogApi } from '../../shared/a2ui/hotel-catalog'

type Message = { createSurface: { dataModel?: Record<string, unknown> } }

function expressFor(persona: PersonaId): string {
  const messages = structuredClone(PERSONA_SURFACES[persona]().messages) as Message[]
  delete messages[0]!.createSurface.dataModel
  return `<a2ui>\n${new ExpressDecompiler(hotelCatalogApi as never, 'v1.0').decompile(messages as never)}\n</a2ui>`
}
const reply = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: 'end_turn' },
  usage: { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 10, text: 10, reasoning: 0 } },
  warnings: []
})
const mockModel = (...texts: string[]) => new MockLanguageModelV4({ doGenerate: texts.map(reply) })
const input = (persona: PersonaId) => structuredClone(getPersona(persona).input)
const composePage = (options: ComposeOptions) => compose({ policy: async () => [], ...options })

/** unstorage's key normalisation: '/' and '\\' become ':', runs of ':' collapse, and anything after '?' is dropped. */
const normalizeKey = (key: string) => key.split('?')[0]!.replace(/[/\\]/g, ':').replace(/:+/g, ':').replace(/^:|:$/g, '')

/** A store like Redis behind Nitro's useStorage: shared by every instance given it; records the TTLs asked for. */
function memoryStore() {
  const items = new Map<string, unknown>()
  const ttls = new Map<string, number | undefined>()
  const store: KeyValueStore = {
    getItem: async key => structuredClone(items.get(normalizeKey(key)) ?? null) as never,
    setItem: async (key, value, opts) => {
      items.set(normalizeKey(key), structuredClone(value))
      ttls.set(normalizeKey(key), opts?.ttl)
    }
  }
  return { store, items, ttls }
}

describe('single flight: concurrent visitors with the same brief', () => {
  it('make one model call and one rate-limit check, and all get the page', async () => {
    const flights = createSingleFlight()
    const model = mockModel(expressFor('family-de'), expressFor('family-de'))
    let checks = 0
    const allowModelCall = () => (checks++, true)
    const pages = await Promise.all([1, 2, 3].map(() => composePage({ input: input('family-de'), model, flights, allowModelCall })))
    expect(model.doGenerateCalls).toHaveLength(1)
    expect(checks).toBe(1)
    expect(pages.map(p => [p.source, p.cached])).toEqual([['model', false], ['model', true], ['model', true]])
    expect(pages[1]!.messages).toEqual(pages[0]!.messages)
  })

  it('share the fallback of a failed composition instead of retrying it each', async () => {
    const flights = createSingleFlight()
    const model = mockModel('no page here', 'still none')
    const pages = await Promise.all([1, 2].map(() => composePage({ input: input('family-de'), model, flights })))
    expect(model.doGenerateCalls).toHaveLength(2) // the leader's two attempts only
    expect(pages.map(p => [p.source, p.fallbackReason])).toEqual([['fallback', 'invalid'], ['fallback', 'invalid']])
  })

  it('let a waiting visitor who leaves go at once', async () => {
    const flights = createSingleFlight()
    let release!: (ok: boolean) => void
    const allowModelCall = () => new Promise<boolean>(r => (release = r))
    const model = mockModel(expressFor('family-de'))
    const leader = composePage({ input: input('family-de'), model, flights, allowModelCall })
    const gone = new AbortController()
    const follower = composePage({ input: input('family-de'), model, flights, abortSignal: gone.signal })
    await new Promise(r => setTimeout(r, 5))
    gone.abort()
    expect((await follower).fallbackReason).toBe('aborted')
    release(true)
    expect((await leader).source).toBe('model')
  })

  it('pick a new leader when the first visitor leaves, instead of each composing', async () => {
    const flights = createSingleFlight()
    // Like a real model: an aborted call fails.
    const model = new MockLanguageModelV4({
      doGenerate: async ({ abortSignal }) => {
        if (abortSignal?.aborted) throw new Error('aborted')
        return reply(expressFor('family-de'))
      }
    })
    const left = new AbortController()
    left.abort()
    const pages = await Promise.all([
      composePage({ input: input('family-de'), model, flights, abortSignal: left.signal }),
      composePage({ input: input('family-de'), model, flights }),
      composePage({ input: input('family-de'), model, flights })
    ])
    expect(pages[0]!.fallbackReason).toBe('aborted')
    expect(model.doGenerateCalls).toHaveLength(2) // the one that left, then one for both others
    expect(pages.slice(1).map(p => [p.source, p.cached])).toEqual([['model', false], ['model', true]])
  })

  it('do not share across different briefs, and forget a flight once it lands', async () => {
    const flights = createSingleFlight()
    const model = mockModel(expressFor('family-de'), expressFor('business-madrid'), expressFor('family-de'))
    await Promise.all([composePage({ input: input('family-de'), model, flights }), composePage({ input: input('business-madrid'), model, flights })])
    await composePage({ input: input('family-de'), model, flights })
    expect(model.doGenerateCalls).toHaveLength(3)
  })
})

describe('page cache in a shared store', () => {
  it('is shared by instances, expires by time, and hands out copies', async () => {
    let now = 0
    const { store, ttls } = memoryStore()
    const a = createStoredPageCache(store, { ttlMs: 60_000, now: () => now })
    const b = createStoredPageCache(store, { ttlMs: 60_000, now: () => now })
    await a.set('k', [{ x: 1 }])
    const got = await b.get('k')
    expect(got).toEqual([{ x: 1 }])
    ;(got![0] as { x: number }).x = 2
    expect(await b.get('k')).toEqual([{ x: 1 }])
    expect([...ttls.values()]).toEqual([60]) // seconds, for stores that expire keys themselves
    now = 60_000
    expect(await b.get('k')).toBeUndefined()
  })

  it('serves a page composed on another instance without a model call', async () => {
    const { store } = memoryStore()
    await composePage({ input: input('family-de'), model: mockModel(expressFor('family-de')), cache: createStoredPageCache(store) })
    const model = mockModel()
    const page = await composePage({ input: input('family-de'), model, cache: createStoredPageCache(store) })
    expect(model.doGenerateCalls).toHaveLength(0)
    expect([page.source, page.cached]).toEqual(['model', true])
  })
})

describe('a store that fails (e.g. Redis down)', () => {
  it('composes without the cache, and refuses model calls when the limit cannot be checked', async () => {
    const down = async () => {
      throw new Error('store down')
    }
    const model = mockModel(expressFor('family-de'))
    const page = await composePage({ input: input('family-de'), model, cache: { get: down, set: down } })
    expect([page.source, page.cached]).toEqual(['model', false])
    const limited = await composePage({ input: input('family-de'), model: mockModel(), allowModelCall: down })
    expect(limited.fallbackReason).toBe('rate-limited')
  })
})

describe('rate limit in a shared store', () => {
  it('keeps IPv6 clients apart despite the store\'s key normalisation', async () => {
    const { store } = memoryStore()
    const limiter = createStoredRateLimiter(store, { perClient: 1, global: 100, windowMs: 60_000, now: () => 0 })
    expect([await limiter.take('2001:db8::1:0'), await limiter.take('2001:db8:1::0'), await limiter.take('::1'), await limiter.take('1')]).toEqual([true, true, true, true])
  })

  it('counts each client and all clients across instances, per window', async () => {
    let now = 0
    const { store, ttls } = memoryStore()
    const options = { perClient: 2, global: 3, windowMs: 10_000, now: () => now }
    const a = createStoredRateLimiter(store, options)
    const b = createStoredRateLimiter(store, options)
    expect([await a.take('x'), await b.take('x'), await a.take('x')]).toEqual([true, true, false])
    expect([await b.take('y'), await a.take('z')]).toEqual([true, false])
    expect(new Set(ttls.values())).toEqual(new Set([10])) // keys live one window
    now = 10_000
    expect(await b.take('x')).toBe(true)
  })
})
