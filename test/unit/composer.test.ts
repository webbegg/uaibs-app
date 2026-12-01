import { describe, expect, it } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'
import { ExpressDecompiler } from '@a2ui/agent'
import { buildBrief, composePage as compose, pageBasis, systemPrompt, type ComposeOptions } from '../../server/composer/compose'
import { checkPage } from '../../server/composer/guardrails'
import { PERSONA_SURFACES, standardPage } from '../../server/a2ui/fixtures'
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

// These tests cover the rule-based guardrails; the model policy check is
// tested in composer-policy.test.ts.
const composePage = (options: ComposeOptions) => compose({ policy: async () => [], ...options })

/** Adds a component to the page root, as a model might. */
const addToRoot = (id: string, ...definitions: string[]) => (t: string) =>
  `${t.replace('root = Column([', `root = Column([${id}, `)}
${definitions.join('\n')}`

const heroHeadline = (headline: string) => (t: string) => t.replace('Ein Sommer, an den sich die Kinder erinnern', headline)

describe('adversarial model answers never reach the visitor', () => {
  it.each([
    ['formatString showing a price', addToRoot('fs', 'fs = Text(formatString("Ab ${/rooms/0/fromTotal/amountCents}, nur noch heute"))')],
    ['openUrl on a button', addToRoot('b', 'b = Button(bl, "primary", openUrl("https://evil.example"))', 'bl = Text("Mehr erfahren")')],
    ['a text field with a literal value', addToRoot('tf', 'tf = TextField("Notiz", "Nur noch 2 Zimmer frei")')],
    ['an image url the model wrote', addToRoot('img', 'img = Image("https://evil.example/x.png", "Pool")')],
    ['a video', addToRoot('v', 'v = Video("https://evil.example/v.mp4")')],
    ['a modal', addToRoot('m', 'm = Modal(mb, mt)', 'mb = Button(mbl, "primary", Event("scrollTo", {section: "rooms"}))', 'mbl = Text("Mehr")', 'mt = Text("Hallo")')],
    ['an unreachable component', (t: string) => `${t}\norphan = Text("Hallo")`],
    ['a booking event on the hero button', (t: string) => t.replace('Event("scrollTo", {section: "rooms"})', 'Event("startBooking")')],
    ['English urgency', heroHeadline('Only a few rooms left this summer')],
    ['selling out', heroHeadline('Selling out quickly for the summer')],
    ['German scarcity', heroHeadline('Wenige Zimmer frei, schnell sein')],
    ['limited availability', heroHeadline('Limited availability for families')],
    ['Spanish limited offer', heroHeadline('Oferta limitada para familias')],
    ['fullwidth digits', heroHeadline('Ab ４９ pro Nacht')],
    ['Arabic-Indic digits', heroHeadline('Ab ٤٩ im Sommer')],
    ['a price in words', heroHeadline('Neunundvierzig pro Nacht')],
    ['a zero-width space inside urgency', heroHeadline('Nur​ noch heute im Angebot')],
    ['Cyrillic look-alikes', heroHeadline('Hurrу, last chаnce')],
    ['a bare domain', heroHeadline('Mehr auf uai-deals.io')],
    ['a Markdown link', addToRoot('md', 'md = Text("[Angebot](//evil.io/x)")')],
    ['a Roman numeral', heroHeadline('Ab Ⅻ Uhr im Sommer')],
    ['small capitals', heroHeadline('ᴏɴʟʏ ᴀ ꜰᴇᴡ ʀᴏᴏᴍꜱ ʟᴇꜰᴛ')],
    ['a hook letter', heroHeadline('ɦurry up for summer')],
    ['extra spaces', heroHeadline('Only a  few  rooms  left')]
  ])('%s', async (_, change) => {
    const bad = expressFor('family-de', change)
    const result = await composePage({ input: input('family-de'), model: mockModel(bad, bad) })
    expect(result.source, JSON.stringify(result.attempts)).toBe('fallback')
  })

  it.each([
    ['unlimited spa access', 'Unbegrenzter Zugang zum Spa'],
    ['a short walk', 'Nur noch einen Katzensprung zum Strand'],
    ['wellness', 'Remise en forme au bord de la mer'],
    ['stress reduction', 'Stress reduction by the sea'],
    ['a night', 'A night to remember in Mallorca'],
    ['no hurry', 'No hurry, just the sea'],
    ['tired (fr)', 'Vous êtes épuisé ? Reposez-vous'],
    ['tired (es)', '¿Agotado del trabajo? Desconecta'],
    ['a weekend brunch', 'Sa.So. Familienbrunch am Pool'],
    ['a French ligature', 'Le cœur de la Costa Brava']
  ])('accepts ordinary copy: %s', async (_, headline) => {
    const result = await composePage({ input: input('family-de'), model: mockModel(expressFor('family-de', heroHeadline(headline))) })
    expect(result.source, JSON.stringify(result.attempts)).toBe('model')
  })
})

describe('Image and Tabs from the model', () => {
  it('accepts a page with a hotel photo and tabs over two sections', async () => {
    const messages = structuredClone(PERSONA_SURFACES['family-de']().messages) as Message[]
    const { data } = PERSONA_SURFACES['family-de']()
    delete messages[0]!.createSurface.dataModel
    const components = messages[0]!.createSurface.components
    const layout = components.find(c => c.id === 'layout')!
    // Rooms stay out of tabs; two other sections go in.
    const [first, second] = (layout.main as string[]).filter(s => s !== 'rooms')
    expect(second).toBeDefined()
    const asset = Object.keys(data.assets)[0]!
    layout.main = ['photo', 'more', ...(layout.main as string[]).filter(s => s !== first && s !== second)]
    components.push(
      { id: 'photo', component: 'Image', url: { '@path': `/assets/${asset}/url` }, description: { '@path': `/assets/${asset}/alt` }, variant: 'largeFeature', fit: 'cover' },
      { id: 'more', component: 'Tabs', tabs: [{ title: 'Zimmer', child: first }, { title: 'Erlebnisse', child: second }] }
    )
    const text = new ExpressDecompiler(hotelCatalogApi as never, 'v1.0').decompile(messages as never)
    const result = await composePage({ input: input('family-de'), model: mockModel(`Hier.\n<a2ui>\n${text}\n</a2ui>`) })
    expect(result.source, JSON.stringify(result.attempts)).toBe('model')
    const got = (result.messages as Message[])[0]!.createSurface.components
    expect(got.find(c => c.id === 'photo')).toMatchObject({ component: 'Image', url: { '@path': `/assets/${asset}/url` } })
    expect(got.find(c => c.id === 'more')).toMatchObject({ component: 'Tabs' })
  })

  it('tells the model how to use them, and that images come from the assets only', () => {
    const prompt = systemPrompt()
    expect(prompt).toMatch(/Image\(\$\/assets\/<id>\/url, \$\/assets\/<id>\/alt/)
    expect(prompt).toMatch(/Tabs\(/)
    expect(prompt).not.toMatch(/\bVideo\(|\bModal\(/)
  })
})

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
    data.personalization.ai = true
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

  it('falls back when the model call fails, without SDK retries', async () => {
    const model = new MockLanguageModelV4({ doGenerate: async () => {
      throw new Error('overloaded')
    } })
    const result = await composePage({ input: input('couple-fr'), model })
    expect(result).toMatchObject({ source: 'fallback', fallbackReason: 'model-error' })
    expect(model.doGenerateCalls).toHaveLength(1)
  })

  it('falls back when the model takes too long', async () => {
    const model = new MockLanguageModelV4({ doGenerate: ({ abortSignal }) => new Promise((_, reject) => {
      abortSignal?.addEventListener('abort', () => reject(abortSignal.reason))
    }) })
    const started = performance.now()
    const result = await composePage({ input: input('couple-fr'), model, timeoutMs: 50 })
    expect(result).toMatchObject({ source: 'fallback', fallbackReason: 'timeout' })
    expect(performance.now() - started).toBeLessThan(1_000)
  })

  it('reports an answer cut off at the token limit', async () => {
    const cut = { ...reply(expressFor('family-de').slice(0, 300)), finishReason: { unified: 'length' as const, raw: 'max_tokens' } }
    const model = new MockLanguageModelV4({ doGenerate: [cut, reply(expressFor('family-de'))] })
    const result = await composePage({ input: input('family-de'), model })
    expect(result.attempts[0]!.problems.join(' ')).toContain('cut off')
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

describe('standardPage', () => {
  it('leaves out sections with no data', () => {
    const i = input('cold-start')
    const intent = inferIntent(i)
    const data = buildPageData({ hotelId: intent.hotelId, locale: 'en-GB', signals: [] })
    data.offers = []
    data.experiences = []
    data.reviews = []
    const components = (standardPage(data, 'neutral').messages as Message[])[0]!.createSurface.components.map(c => c.component)
    expect(components).not.toContain('OfferGrid')
    expect(components).not.toContain('ExperienceGrid')
    expect(components).not.toContain('ReviewHighlights')
    expect(components).toContain('RoomList')
  })

  // Without it, a visitor with no dates can choose a room but never reach checkout.
  it('keeps the reservation summary before any dates are chosen', () => {
    const data = buildPageData({ hotelId: 'uai-sevilla-centro', locale: 'en-GB', signals: [] })
    expect(data.quote).toBeUndefined()
    const components = (standardPage(data, 'neutral').messages as Message[])[0]!.createSurface.components
    expect(components.find(c => c.component === 'BookingLayout')).toMatchObject({ aside: ['quote', 'trust'] })
    expect(components.find(c => c.id === 'quote')).toMatchObject({ component: 'RateSummary', quote: { '@path': '/quote' } })
  })
})

describe('systemPrompt', () => {
  it('asks for no personalisation notice and no opt-out, for now', () => {
    expect(systemPrompt()).not.toMatch(/PersonalizationNotice|optOutPersonalization/)
  })

  // The catalog's own descriptions are part of the prompt: none may say otherwise.
  it('asks for the reservation summary on every page', () => {
    expect(systemPrompt()).toMatch(/quote = RateSummary\([^\n]*always/)
    expect(systemPrompt()).not.toMatch(/RateSummary[^\n]*(when a quote exists|only when)/)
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

  it('does not tell the model to leave out the reservation summary before dates', () => {
    const i = input('cold-start')
    const { intent, data } = pageBasis(i)
    expect(data.quote).toBeUndefined()
    const brief = buildBrief(i, intent, data)
    expect(brief).not.toMatch(/leave out RateSummary/)
    expect(brief).toContain('- quote: none yet (no room chosen); RateSummary shows how to choose one')
  })

  it('leaves out network history without consent', () => {
    const i = input('business-madrid')
    i.network!.consent.personalization = false
    const intent = inferIntent(i)
    const data = buildPageData({ hotelId: intent.hotelId, locale: i.ctx.locale, stay: intent.stay, signals: [] })
    const brief = buildBrief(i, intent, data)
    expect(brief).not.toMatch(/previous stays|network/i)
  })

  // The prompt is the same as for a visitor with no network profile at all.
  const briefOf = (i: ReturnType<typeof input>) => {
    const { intent, data } = pageBasis(i)
    return buildBrief(i, intent, data)
  }
  const withoutNetwork = (i: ReturnType<typeof input>) => {
    const { network: _network, ...rest } = i
    return rest
  }

  it.each([
    ['personalisation consent is off', (i: ReturnType<typeof input>) => { i.network!.consent.personalization = false }],
    ['the consent covers none of the brands of the past stays', (i: ReturnType<typeof input>) => { i.network!.consent.brands = ['UAI Resorts S.L.'] }]
  ])('the prompt carries no network signal when %s', (_, change) => {
    const i = input('business-madrid')
    change(i)
    expect(briefOf(i)).toBe(briefOf(withoutNetwork(i)))
  })
})
