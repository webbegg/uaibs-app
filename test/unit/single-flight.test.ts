import { describe, expect, it } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'
import { ExpressDecompiler } from '@a2ui/agent'
import { composePage as compose, type ComposeOptions } from '../../server/composer/compose'
import { createSingleFlight } from '../../server/composer/single-flight'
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
    let release!: () => void
    const slow = new Promise<void>(r => (release = r))
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        await slow
        return reply(expressFor('family-de'))
      }
    })
    const leader = composePage({ input: input('family-de'), model, flights })
    const gone = new AbortController()
    const follower = composePage({ input: input('family-de'), model, flights, abortSignal: gone.signal })
    await new Promise(r => setTimeout(r, 5))
    gone.abort()
    expect((await follower).fallbackReason).toBe('aborted')
    release()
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
