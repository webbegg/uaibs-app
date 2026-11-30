import { describe, expect, it } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'
import { ExpressDecompiler } from '@a2ui/agent'
import { composePage as compose, pageBasis, standardPageFor, type ComposeOptions } from '../../server/composer/compose'
import { createPageCache } from '../../server/composer/page-cache'
import { clientAddress, createRateLimiter } from '../../server/composer/rate-limit'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { getPersona, type PersonaId } from '../../server/mocks/personas'
import { hotelCatalogApi } from '../../shared/a2ui/hotel-catalog'

type Message = { createSurface: { dataModel?: Record<string, unknown>, components: Array<Record<string, unknown>> } }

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
const dataOf = (messages: unknown[]) => (messages[0] as Message).createSurface.dataModel

describe('page basis: any visitor input gives a page', () => {
  const family = input('family-de')
  const broken: Array<[string, unknown]> = [
    ['a search for an unknown hotel', { ...family, session: { ...family.session, searches: [{ ...family.session.searches[0]!, hotelId: 'nope' }] } }],
    ['a search ending before it starts', { ...family, session: { ...family.session, searches: [{ ...family.session.searches[0]!, checkIn: '2027-08-09', checkOut: '2027-08-02' }] } }],
    ['an invalid locale', { ...family, ctx: { ...family.ctx, locale: '!!' } }],
    ['input that is not a profile', { hello: 'world' }]
  ]

  it.each(broken)('%s → the standard page, without throwing', async (_, bad) => {
    const basis = pageBasis(bad)
    expect(basis.data.hotel.id).toBeTruthy()
    expect(standardPageFor(bad).messages.length).toBeGreaterThan(0)
    const result = await composePage({ input: bad as never })
    expect(result.source).toBe('fallback')
    expect(result.messages.length).toBeGreaterThan(0)
  })

  it('keeps a valid profile as it is', () => {
    const basis = pageBasis(family)
    expect(basis.input).toEqual(family)
    expect(basis.intent.segment).toBe('family')
  })

  it('the standard page needs no model, carries the server data and does not claim AI', () => {
    const { messages, data } = standardPageFor(family)
    expect(dataOf(messages)).toEqual(data)
    expect(data.personalization.ai).toBe(false)
  })

  it('only model pages say they were composed with AI', async () => {
    const page = await composePage({ input: family, model: mockModel(expressFor('family-de')) })
    expect(page.data.personalization.ai).toBe(true)
    expect((dataOf(page.messages) as { personalization: { ai: boolean } }).personalization.ai).toBe(true)
    const fallback = await composePage({ input: family })
    expect(fallback.data.personalization.ai).toBe(false)
  })
})

describe('composed page cache (keyed by what the model sees)', () => {
  it('serves the same brief from the cache, with this visitor\'s data, and no model call', async () => {
    const cache = createPageCache()
    const model = mockModel(expressFor('family-de'))
    const first = await composePage({ input: input('family-de'), model, cache })
    const second = await composePage({ input: input('family-de'), model, cache })
    expect(model.doGenerateCalls).toHaveLength(1)
    expect([first.source, first.cached], 'first').toEqual(['model', false])
    expect([second.source, second.cached], 'second').toEqual(['model', true])
    expect(second.messages).toEqual(first.messages)
    expect(dataOf(second.messages)).toEqual(second.data)
  })

  it('calls the model again for a different brief', async () => {
    const cache = createPageCache()
    const model = mockModel(expressFor('family-de'), expressFor('business-madrid'))
    await composePage({ input: input('family-de'), model, cache })
    const other = await composePage({ input: input('business-madrid'), model, cache })
    expect(model.doGenerateCalls).toHaveLength(2)
    expect(other.cached).toBe(false)
  })

  it('does not cache fallbacks', async () => {
    const cache = createPageCache()
    await composePage({ input: input('family-de'), model: mockModel('no page here', 'still none'), cache })
    const model = mockModel(expressFor('family-de'))
    const result = await composePage({ input: input('family-de'), model, cache })
    expect(model.doGenerateCalls).toHaveLength(1)
    expect(result.source).toBe('model')
  })

  it('forgets entries after their time and beyond its size', async () => {
    let now = 0
    const cache = createPageCache({ ttlMs: 1000, maxEntries: 2, now: () => now })
    await cache.set('a', [1])
    await cache.set('b', [2])
    await cache.set('c', [3])
    expect(await cache.get('a')).toBeUndefined()
    expect(await cache.get('b')).toEqual([2])
    now = 1001
    expect(await cache.get('c')).toBeUndefined()
  })
})

describe('rate limit on model calls', () => {
  it('serves the standard page instead of calling the model when the limit is reached', async () => {
    const model = mockModel(expressFor('family-de'))
    const result = await composePage({ input: input('family-de'), model, allowModelCall: () => false })
    expect(model.doGenerateCalls).toHaveLength(0)
    expect([result.source, result.fallbackReason]).toEqual(['fallback', 'rate-limited'])
  })

  it('still serves cached pages when the limit is reached', async () => {
    const cache = createPageCache()
    await composePage({ input: input('family-de'), model: mockModel(expressFor('family-de')), cache })
    const result = await composePage({ input: input('family-de'), model: mockModel(), cache, allowModelCall: () => false })
    expect([result.source, result.cached]).toEqual(['model', true])
  })

  it('limits each client and all clients together, per window', async () => {
    let now = 0
    const limiter = createRateLimiter({ perClient: 2, global: 3, windowMs: 1000, now: () => now })
    expect([await limiter.take('a'), await limiter.take('a'), await limiter.take('a')]).toEqual([true, true, false])
    expect([await limiter.take('b'), await limiter.take('c')]).toEqual([true, false])
    now = 1000
    expect(await limiter.take('a')).toBe(true)
  })

  it('does not let new clients push a limited client out within its window', async () => {
    const limiter = createRateLimiter({ perClient: 1, global: 1_000_000, windowMs: 1000, maxClients: 3, now: () => 0 })
    expect([await limiter.take('victim'), await limiter.take('victim')]).toEqual([true, false])
    for (const c of ['x1', 'x2', 'x3']) await limiter.take(c)
    expect(await limiter.take('victim')).toBe(false)
  })

  it('keys clients by the address the trusted proxy appended, not one the client sent', () => {
    expect(clientAddress({ forwardedFor: '7.7.7.1, 203.0.113.9', socket: '10.0.0.2', trustProxy: true })).toBe('203.0.113.9')
    expect(clientAddress({ forwardedFor: '7.7.7.1, 203.0.113.9', socket: '10.0.0.2', trustProxy: false })).toBe('10.0.0.2')
    expect(clientAddress({ forwardedFor: undefined, socket: undefined, trustProxy: true })).toBe('unknown')
  })

  it('keeps a bounded number of clients', async () => {
    const limiter = createRateLimiter({ perClient: 1, global: 1_000_000, windowMs: 1000, maxClients: 10, now: () => 0 })
    for (let i = 0; i < 100; i++) await limiter.take(`c${i}`)
    expect(limiter.clientCount()).toBeLessThanOrEqual(10)
  })
})
