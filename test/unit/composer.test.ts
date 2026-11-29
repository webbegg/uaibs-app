import { describe, expect, it } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'
import { ExpressDecompiler } from '@a2ui/agent'
import { buildBrief, composePage } from '../../server/composer/compose'
import { checkPage } from '../../server/composer/guardrails'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { getPersona, type PersonaId } from '../../server/mocks/personas'
import { inferIntent } from '../../server/personalization/intent'
import { buildPageData } from '../../server/a2ui/page-data'
import { hotelCatalogApi } from '../../shared/a2ui/hotel-catalog'

type Message = { createSurface: { dataModel?: unknown, components: Array<Record<string, unknown>> } }

/** The hand-written page as A2UI Express, i.e. a perfect model answer. */
function expressFor(persona: PersonaId, change?: (text: string) => string): string {
  const messages = structuredClone(PERSONA_SURFACES[persona]().messages) as Message[]
  delete messages[0]!.createSurface.dataModel
  const text = new ExpressDecompiler(hotelCatalogApi as never, 'v1.0').decompile(messages as never)
  return `Here is the page.\n<a2ui>\n${change ? change(text) : text}\n</a2ui>`
}

const reply = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: 'end_turn' },
  usage: { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 10, text: 10, reasoning: 0 } },
  warnings: []
})

const mockModel = (...texts: string[]) => new MockLanguageModelV4({ doGenerate: texts.map(reply) })

const promptText = (call: MockLanguageModelV4['doGenerateCalls'][number]) =>
  call.prompt.map(m => typeof m.content === 'string' ? m.content : m.content.map(p => ('text' in p ? p.text : '')).join('')).join('\n')

const input = (persona: PersonaId) => structuredClone(getPersona(persona).input)

describe('A2UI Express round trip', () => {
  it.each(Object.keys(PERSONA_SURFACES) as PersonaId[])('the %s page survives decompile → parse', async (persona) => {
    const result = await composePage({ input: input(persona), model: mockModel(expressFor(persona)) })
    expect(result.source).toBe('model')
    const expected = PERSONA_SURFACES[persona]().messages as Message[]
    const got = result.messages as Message[]
    expect(got[0]!.createSurface.components).toEqual(expected[0]!.createSurface.components)
  })
})

describe('composePage', () => {
  it('uses a valid model page and injects the server data model', async () => {
    const model = mockModel(expressFor('family-de'))
    const result = await composePage({ input: input('family-de'), model })
    expect(result).toMatchObject({ source: 'model', attempts: [{ problems: [] }] })
    const data = buildPageData({ hotelId: 'uai-mallorca-family', locale: 'de-DE', stay: inferIntent(input('family-de')).stay, signals: result.data.personalization.signals })
    expect((result.messages as Message[])[0]!.createSurface.dataModel).toEqual(data)
    expect(checkPage(result.messages.map(m => ({ ...m, createSurface: { ...(m as Message).createSurface, dataModel: undefined } })), result.data)).toEqual([])

    const [call] = model.doGenerateCalls
    const prompt = promptText(call!)
    expect(prompt).toContain('A2UI Express')
    expect(prompt).toContain('HotelHero(')
    expect(prompt).toContain('UAI Alcúdia Family Resort')
  })

  it('retries once with the problems when the first page breaks a rule', async () => {
    const bad = expressFor('family-de', t => t.replace('Ein Sommer, an den sich die Kinder erinnern', 'Ab 49 € pro Nacht'))
    const model = mockModel(bad, expressFor('family-de'))
    const result = await composePage({ input: input('family-de'), model })
    expect(result.source).toBe('model')
    expect(result.attempts).toHaveLength(2)
    expect(result.attempts[0]!.problems.join(' ')).toContain('numbers or prices')
    expect(promptText(model.doGenerateCalls[1]!)).toContain('numbers or prices')
  })

  it('retries when the answer does not parse', async () => {
    const model = mockModel('<a2ui>\nroot = Column([oops\n</a2ui>', expressFor('family-de'))
    const result = await composePage({ input: input('family-de'), model })
    expect(result.source).toBe('model')
    expect(result.attempts[0]!.problems).toHaveLength(1)
  })

  it('falls back to the standard page after two bad answers', async () => {
    const urgent = expressFor('family-de', t => t.replace('Familiensuiten ansehen', 'Nur noch wenige frei!'))
    const result = await composePage({ input: input('family-de'), model: mockModel(urgent, urgent) })
    expect(result).toMatchObject({ source: 'fallback', fallbackReason: 'invalid' })
    expect(result.attempts).toHaveLength(2)
    const messages = structuredClone(result.messages) as Message[]
    delete messages[0]!.createSurface.dataModel
    expect(checkPage(messages, result.data)).toEqual([])
  })

  it('never uses data the model writes', async () => {
    const injected = expressFor('family-de', t => t.replace('surface("page")', 'surface("page")\n$/rooms/0/fromTotal = {amountCents: 100, nights: 1}'))
    const result = await composePage({ input: input('family-de'), model: mockModel(injected, injected) })
    expect(result.source).toBe('fallback')
    expect(result.attempts[0]!.problems.join(' ')).toContain('data model')
    expect(result.data.rooms[0]!.fromTotal!.amountCents).not.toBe(100)
  })

  it('falls back when the model call fails', async () => {
    const model = new MockLanguageModelV4({ doGenerate: async () => {
      throw new Error('overloaded')
    } })
    const result = await composePage({ input: input('couple-fr'), model })
    expect(result).toMatchObject({ source: 'fallback', fallbackReason: 'model-error' })
  })

  it('falls back without a model', async () => {
    const result = await composePage({ input: input('cold-start') })
    expect(result).toMatchObject({ source: 'fallback', fallbackReason: 'no-model', attempts: [] })
  })

  it.each(Object.keys(PERSONA_SURFACES) as PersonaId[])('the %s fallback page passes the guardrails', async (persona) => {
    const result = await composePage({ input: input(persona) })
    const messages = structuredClone(result.messages) as Message[]
    expect(messages[0]!.createSurface.dataModel).toEqual(result.data)
    delete messages[0]!.createSurface.dataModel
    expect(checkPage(messages, result.data)).toEqual([])
  })
})

describe('buildBrief', () => {
  it('gives the model no prices', () => {
    const i = input('family-de')
    const intent = inferIntent(i)
    const data = buildPageData({ hotelId: intent.hotelId, locale: i.ctx.locale, stay: intent.stay, signals: [] })
    const brief = buildBrief(i, intent, data)
    expect(brief).not.toMatch(/€|amountCents|totalCents/)
    for (const room of data.rooms) expect(brief).not.toContain(String(room.fromTotal!.amountCents))
    expect(brief).toContain('mallorca_hero_pool')
    expect(brief).toContain('de-DE')
  })

  it('leaves out network history without consent', () => {
    const i = input('business-madrid')
    i.network!.consent.personalization = false
    const intent = inferIntent(i)
    const data = buildPageData({ hotelId: intent.hotelId, locale: i.ctx.locale, stay: intent.stay, signals: [] })
    const brief = buildBrief(i, intent, data)
    expect(brief).not.toMatch(/previous stays|network/i)
  })
})
