import { describe, expect, it } from 'vitest'
import { checkPage, type Violation } from '../../server/composer/guardrails'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import type { PageData } from '../../shared/hotel/page-data'
import type { PersonaId } from '../../server/mocks/personas'

type Component = Record<string, unknown> & { id: string, component: string }
type Message = { version?: string, createSurface?: { surfaceId: string, catalogId: string, components: Component[], dataModel?: unknown } } & Record<string, unknown>

/** A persona page as the model would send it: the fixture without its data model. */
function modelOutput(persona: PersonaId = 'family-de'): { messages: Message[], data: PageData, component: (id: string) => Component } {
  const { messages, data } = PERSONA_SURFACES[persona]()
  const out = structuredClone(messages) as Message[]
  delete out[0]!.createSurface!.dataModel
  const component = (id: string) => out[0]!.createSurface!.components.find(c => c.id === id)!
  return { messages: out, data, component }
}

const codes = (violations: Violation[]) => [...new Set(violations.map(v => v.code))]

describe('checkPage', () => {
  it.each(Object.keys(PERSONA_SURFACES) as PersonaId[])('accepts the hand-written %s page', (persona) => {
    const { messages, data } = modelOutput(persona)
    expect(checkPage(messages, data)).toEqual([])
  })

  describe('structure', () => {
    it('needs exactly one createSurface for the page, in the hotel catalog', () => {
      const { messages, data } = modelOutput()
      expect(codes(checkPage([], data))).toEqual(['structure'])
      expect(codes(checkPage([...messages, { version: '1.0', deleteSurface: { surfaceId: 'page' } }], data))).toEqual(['structure'])
      const other = structuredClone(messages)
      other[0]!.createSurface!.surfaceId = 'chat'
      expect(codes(checkPage(other, data))).toEqual(['structure'])
    })

    it('rejects a personalisation notice: the page shows none for now', () => {
      const { messages, data, component } = modelOutput()
      const root = component('root')
      const components = messages[0]!.createSurface!.components.filter(c => c.id !== 'notice')
      components.push({ id: 'notice', component: 'PersonalizationNotice', signals: { '@path': '/personalization/signals' } })
      messages[0]!.createSurface!.components = components
      root.children = ['notice', ...(root.children as string[]).filter(c => c !== 'notice')]
      expect(codes(checkPage(messages, data))).toEqual(['component'])
    })
  })

  describe('truth: facts only from the server data model', () => {
    it('rejects any data the model writes', () => {
      const { messages, data } = modelOutput()
      const withData = structuredClone(messages)
      withData[0]!.createSurface!.dataModel = { rooms: [{ name: 'Fake suite', fromTotal: { amountCents: 100, nights: 1 } }] }
      expect(codes(checkPage(withData, data))).toEqual(['data-write'])
      const update = [...messages, { version: '1.0', updateDataModel: { surfaceId: 'page', path: '/rooms/0/fromTotal', value: { amountCents: 100 } } }]
      expect(codes(checkPage(update, data))).toContain('data-write')
    })

    it('rejects a binding to a path that does not exist', () => {
      const { messages, data, component } = modelOutput()
      component('hero').asset = { '@path': '/assets/made_up_photo' }
      expect(checkPage(messages, data)).toEqual([expect.objectContaining({ code: 'unknown-path', componentId: 'hero' })])
    })

    it('rejects a binding to the wrong kind of data', () => {
      const { messages, data, component } = modelOutput()
      component('hero').asset = { '@path': '/hotel' }
      component('booking').booking = { '@path': '/meta' }
      expect(checkPage(messages, data).map(v => [v.code, v.componentId])).toEqual([['binding-path', 'hero'], ['binding-path', 'booking']])
    })

    it('needs the room card choice when its rates can be booked', () => {
      const { messages, data, component } = modelOutput()
      delete component('room_card').choice
      expect(checkPage(messages, data).map(v => [v.code, v.componentId])).toEqual([['prop', 'room_card']])
    })

    it('binds the room card choice only to /choice', () => {
      const { messages, data, component } = modelOutput()
      component('room_card').choice = { '@path': '/booking' }
      expect(checkPage(messages, data).map(v => [v.code, v.componentId])).toEqual([['binding-path', 'room_card']])
    })

    it('rejects text bound to data', () => {
      const { messages, data, component } = modelOutput()
      component('hero_cta_label').text = { '@path': '/rooms/0/name' }
      expect(codes(checkPage(messages, data))).toEqual(['binding-path'])
    })

    it('templates only cards over their own list', () => {
      const { messages, data, component } = modelOutput()
      component('offers').children = { componentId: 'offer_card', path: '/rooms' }
      expect(codes(checkPage(messages, data))).toEqual(['binding-path'])
    })

    it('rejects a card bound to its item outside a template', () => {
      const { messages, data, component } = modelOutput()
      component('root').children = [...component('root').children as string[], 'room_card']
      expect(codes(checkPage(messages, data))).toEqual(['binding-path'])
    })

    it('rejects a free-cancellation badge when there is no quote', () => {
      const { messages, data } = modelOutput('couple-fr')
      const trust = messages[0]!.createSurface!.components.find(c => c.id === 'trust')!
      trust.freeCancellation = { '@path': '/quote/freeCancellation' }
      expect(codes(checkPage(messages, data))).toEqual(['unknown-path'])
    })

    // Choosing a room fills /quote later; the summary is where it then shows.
    it('accepts the reservation summary before there is a quote', () => {
      const { messages, data } = modelOutput('couple-fr')
      expect(data.quote).toBeUndefined()
      expect(messages[0]!.createSurface!.components.find(c => c.id === 'quote')).toMatchObject({ component: 'RateSummary' })
      expect(checkPage(messages, data)).toEqual([])
    })

    it('still binds only the summary quote to an empty /quote, and nothing below it', () => {
      const { messages, data, component } = modelOutput('couple-fr')
      component('quote').quote = { '@path': '/quote/roomName' }
      component('quote').hotel = { '@path': '/quote' }
      expect(checkPage(messages, data).map(v => [v.code, v.componentId])).toEqual([['binding-path', 'quote'], ['binding-path', 'quote']])
    })

    // Without it, a visitor can choose a room but never reach checkout.
    it('needs the reservation summary on a page whose rooms can be booked', () => {
      const { messages, data, component } = modelOutput('cold-start')
      component('layout').aside = (component('layout').aside as string[]).filter(id => id !== 'quote')
      const components = messages[0]!.createSurface!.components
      components.splice(components.findIndex(c => c.id === 'quote'), 1)
      expect(checkPage(messages, data).map(v => [v.code, v.componentId])).toEqual([['structure', undefined]])
    })

    it.each(['quote', 'action'])('needs the summary\'s %s to reach checkout', (prop) => {
      const { messages, data, component } = modelOutput('cold-start')
      const { [prop]: _dropped, ...rest } = component('quote')
      const components = messages[0]!.createSurface!.components
      components[components.findIndex(c => c.id === 'quote')] = rest as typeof components[number]
      expect(checkPage(messages, data).map(v => v.code)).toContain('structure')
    })
  })

  describe('actions', () => {
    it('allows only the booking events, with their own context', () => {
      const { messages, data, component } = modelOutput()
      component('booking').action = { event: { name: 'chargeCard' } }
      component('hero_cta').action = { functionCall: { call: 'openUrl', args: { url: 'https://evil.example' } } }
      component('room_card').action = { event: { name: 'selectRoom', context: { roomId: { '@path': '/meta/locale' } } } }
      expect(checkPage(messages, data).map(v => [v.code, v.componentId])).toEqual([
        ['action', 'booking'], ['action', 'room_card'], ['action', 'hero_cta']
      ])
    })

    it('rejects function calls anywhere (the compiler writes `@call`)', () => {
      const { messages, data, component } = modelOutput()
      component('hero_cta_label').text = { '@call': 'formatString', 'args': { value: '${/rooms/0/fromTotal/amountCents}' }, 'returnType': 'string' }
      component('hero').subhead = { '@call': 'formatString', 'args': { value: 'x' } }
      expect(codes(checkPage(messages, data))).toEqual(['prop-value'])
    })

    it('each event only from its own component, with its full context', () => {
      const { messages, data, component } = modelOutput()
      component('hero_cta').action = { event: { name: 'startBooking', context: { quote: { '@path': '/quote' } } } }
      component('booking').action = { event: { name: 'searchAvailability' } }
      component('room_card').action = { event: { name: 'selectRoom', context: { roomId: { '@path': 'id' }, booking: { '@path': '/booking' } } } }
      expect(checkPage(messages, data).map(v => [v.code, v.componentId])).toEqual([['action', 'booking'], ['action', 'room_card'], ['action', 'hero_cta']])
    })
  })

  describe('only the props each component needs', () => {
    it('rejects accessibility text', () => {
      const { messages, data, component } = modelOutput()
      component('hero').accessibility = { label: 'Nur noch 2 Zimmer!' }
      expect(codes(checkPage(messages, data))).toEqual(['prop'])
    })

    it('rejects extensions', () => {
      const { messages, data, component } = modelOutput()
      component('trust')['@metadata'] = { extensions: { note: 'https://evil.example/49' } }
      expect(codes(checkPage(messages, data))).toEqual(['prop'])
    })

    it('rejects an icon drawn from a path', () => {
      const { messages, data, component } = modelOutput()
      component('hero_cta').child = 'icon'
      const components = messages[0]!.createSurface!.components
      messages[0]!.createSurface!.components = [...components.filter(c => c.id !== 'hero_cta_label'), { id: 'icon', component: 'Icon', name: { svgPath: 'M0 0 L10 10' } }]
      expect(codes(checkPage(messages, data))).toEqual(['prop-value'])
    })

    it('rejects components the landing page does not use', () => {
      const { messages, data, component } = modelOutput()
      component('root').children = [...component('root').children as string[], 'field']
      messages[0]!.createSurface!.components.push({ id: 'field', component: 'TextField', label: 'Notiz', value: 'Nur noch 2 Zimmer' })
      expect(codes(checkPage(messages, data))).toEqual(['component'])
    })

    it('rejects components not reachable from the root', () => {
      const { messages, data } = modelOutput()
      messages[0]!.createSurface!.components.push({ id: 'orphan', component: 'Text', text: 'Hallo' })
      expect(codes(checkPage(messages, data))).toEqual(['structure'])
    })

    it('rejects surface options the page does not use', () => {
      const { messages, data } = modelOutput()
      ;(messages[0]!.createSurface as Record<string, unknown>).sendDataModel = true
      expect(codes(checkPage(messages, data))).toEqual(['structure'])
    })
  })

  describe('Image and Tabs', () => {
    /** Adds components under the layout's main column. */
    function withMain(added: Component[], persona: PersonaId = 'family-de') {
      const page = modelOutput(persona)
      const layout = page.component('layout')
      layout.main = [added[0]!.id, ...(layout.main as string[])]
      page.messages[0]!.createSurface!.components.push(...added)
      return page
    }
    const assetId = (data: PageData) => Object.keys(data.assets)[0]!
    const image = (id: string, asset: string, extra: Record<string, unknown> = {}): Component => ({
      id, component: 'Image', url: { '@path': `/assets/${asset}/url` }, description: { '@path': `/assets/${asset}/alt` }, variant: 'mediumFeature', fit: 'cover', ...extra
    })

    it('accepts an image bound to an asset url and its alt text', () => {
      const { data } = modelOutput()
      const { messages } = withMain([image('photo', assetId(data))])
      expect(checkPage(messages, data)).toEqual([])
    })

    it('rejects an image url the model writes, or binds to anything but an asset url', () => {
      const { data } = modelOutput()
      const written = withMain([image('photo', assetId(data), { url: 'https://evil.test/x.png' })])
      expect(checkPage(written.messages, data).map(v => [v.code, v.componentId])).toEqual([['prop-value', 'photo']])
      const wrongPath = withMain([image('photo', assetId(data), { url: { '@path': '/hotel/name' } })])
      expect(checkPage(wrongPath.messages, data).map(v => [v.code, v.componentId])).toEqual([['binding-path', 'photo']])
      const missing = withMain([image('photo', 'made_up_photo')])
      expect(codes(checkPage(missing.messages, data))).toEqual(['unknown-path'])
    })

    it('needs the alt text of the same asset, from data', () => {
      const { data } = modelOutput()
      const ids = Object.keys(data.assets)
      expect(ids.length).toBeGreaterThan(1)
      const other = withMain([image('photo', ids[0]!, { description: { '@path': `/assets/${ids[1]}/alt` } })])
      expect(checkPage(other.messages, data).map(v => [v.code, v.componentId])).toEqual([['binding-path', 'photo']])
      const written = withMain([image('photo', ids[0]!, { description: 'Ein Pool' })])
      expect(codes(checkPage(written.messages, data))).toEqual(['prop-value'])
      const { url, component, id } = image('photo', ids[0]!)
      const none = withMain([{ id, component, url }])
      expect(checkPage(none.messages, data).map(v => [v.code, v.componentId])).toEqual([['prop', 'photo']])
      const { description } = image('photo', ids[0]!)
      const noUrl = withMain([{ id, component, description }])
      expect(checkPage(noUrl.messages, data).map(v => [v.code, v.componentId])).toEqual([['prop', 'photo']])
    })

    /** Moves main sections into one Tabs, in place of the first. */
    function tabbed(sections: string[]) {
      const page = modelOutput()
      const layout = page.component('layout')
      const main = (layout.main as string[]).filter(s => !sections.includes(s))
      layout.main = ['more', ...main]
      page.messages[0]!.createSurface!.components.push({ id: 'more', component: 'Tabs', tabs: sections.map(s => ({ title: 'Teil', child: s })) })
      return page
    }

    it('keeps the rooms out of tabs: choosing an offer scrolls to them', () => {
      const page = tabbed(['rooms'])
      // The hero button scrolls to the rooms too.
      expect(checkPage(page.messages, page.data).map(v => [v.code, v.componentId])).toEqual([['structure', 'rooms'], ['action', 'hero_cta']])
    })

    it('rejects a button that scrolls to a section inside tabs', () => {
      const page = tabbed(['experiences'])
      expect(checkPage(page.messages, page.data)).toEqual([])
      page.component('hero_cta').action = { event: { name: 'scrollTo', context: { section: 'experiences' } } }
      expect(checkPage(page.messages, page.data).map(v => [v.code, v.componentId])).toEqual([['action', 'hero_cta']])
    })

    it('accepts tabs over sections, with titles checked as copy', () => {
      const { data } = modelOutput()
      const page = withMain([{ id: 'more', component: 'Tabs', tabs: [{ title: 'Zimmer', child: 'tab_photo' }, { title: 'Bewertungen', child: 'tab_text' }] }])
      page.messages[0]!.createSurface!.components.push(image('tab_photo', assetId(data)), { id: 'tab_text', component: 'Text', text: 'Was Gäste sagen' })
      expect(checkPage(page.messages, data)).toEqual([])
      ;(page.component('more').tabs as Array<{ title: string }>)[1]!.title = 'Nur noch 2 Zimmer'
      expect(codes(checkPage(page.messages, data))).toEqual(['copy-number', 'copy-urgency'])
    })

    it('rejects malformed tabs: bound titles, unknown children, extra keys', () => {
      const { data } = modelOutput()
      const tabsOf = (tabs: unknown) => {
        const page = withMain([{ id: 'more', component: 'Tabs', tabs }])
        page.messages[0]!.createSurface!.components.push({ id: 'tab_text', component: 'Text', text: 'Hallo' })
        return checkPage(page.messages, data)
      }
      expect(codes(tabsOf([{ title: { '@path': '/hotel/name' }, child: 'tab_text' }]))).toEqual(['prop-value'])
      expect(codes(tabsOf([{ title: 'Eins', child: 'nowhere' }]))).toContain('prop-value')
      expect(codes(tabsOf([{ title: 'Eins', child: 'tab_text', icon: 'x' }]))).toEqual(['prop-value'])
      expect(codes(tabsOf([]))).toContain('prop-value')
    })
  })

  describe('policy: copy written by the model', () => {
    it.each([
      ['a price', 'Ab 49 € pro Nacht'],
      ['a number', 'Platz für 5 Personen'],
      ['a currency word', 'Ein Urlaub für wenige Euro']
    ])('rejects %s', (_, headline) => {
      const { messages, data, component } = modelOutput()
      component('hero').headline = headline
      expect(checkPage(messages, data)).toEqual([expect.objectContaining({ code: 'copy-number', componentId: 'hero' })])
    })

    it.each([
      ['de', 'Nur noch wenige Zimmer frei!'],
      ['en', 'Hurry, rooms are selling fast'],
      ['es', 'Últimas habitaciones disponibles'],
      ['fr', 'Dépêchez-vous, presque complet']
    ])('rejects urgency and scarcity (%s)', (_, text) => {
      const { messages, data, component } = modelOutput()
      component('hero_cta_label').text = text
      expect(codes(checkPage(messages, data))).toEqual(['copy-urgency'])
    })

    it.each([
      ['free cancellation', 'Kostenlose Stornierung inklusive'],
      ['best price', 'Garantiert der beste Preis'],
      ['a discount', 'Jetzt mit Rabatt buchen']
    ])('rejects claims only data may make: %s', (_, pitch) => {
      const { messages, data, component } = modelOutput()
      component('room_card').pitch = pitch
      expect(codes(checkPage(messages, data))).toEqual(['copy-claim'])
    })

    it('rejects links and e-mail addresses', () => {
      const { messages, data, component } = modelOutput()
      component('hero').subhead = 'Mehr auf www.example.com'
      component('rooms').title = 'Fragen an info@example.com'
      expect(codes(checkPage(messages, data))).toEqual(['copy-url'])
    })

    it('accepts number words and ordinary copy', () => {
      const { messages, data, component } = modelOutput('couple-fr')
      expect(component('hero').headline).toContain('deux')
      expect(checkPage(messages, data)).toEqual([])
    })
  })
})
