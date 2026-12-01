import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { MessageProcessor, type ActionPayload } from '@a2ui/web_core'
import { A2uiSurface } from '~/a2ui'
import { hotelCatalog } from '~/a2ui/catalog/hotel'
import { createHotelMeta } from '~/a2ui/catalog/hotel/meta'
import type { PageData } from '#shared/hotel/page-data'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { BOOKING_ACTIONS } from '../../server/actions/booking'
import { pageBasis } from '../../server/composer/compose'
import { getPersona } from '../../server/mocks/personas'
import type { PersonaId } from '../../server/mocks/personas'

type Messages = Array<{ createSurface: { dataModel: PageData, components: Array<Record<string, unknown>> } }>

/** Renders a persona page, optionally changing its data model first. */
async function render(persona: PersonaId, change?: (data: PageData) => void, options: { attachTo?: Element, notice?: boolean } = {}) {
  const { notice, ...mountOptions } = options
  const messages = structuredClone(PERSONA_SURFACES[persona]().messages) as Messages
  change?.(messages[0]!.createSurface.dataModel)
  // Pages show no notice for now; the component stays in the catalog for later.
  if (notice) {
    const components = messages[0]!.createSurface.components
    const root = components.find(c => c.id === 'root')!
    root.children = ['notice', ...(root.children as string[])]
    components.push({ id: 'notice', component: 'PersonalizationNotice', signals: { '@path': '/personalization/signals' }, optOut: { event: { name: 'optOutPersonalization' } } })
  }
  const actions: ActionPayload[] = []
  const processor = new MessageProcessor([hotelCatalog], action => void actions.push(action))
  processor.processMessages(messages as never)
  const surface = processor.getSurface('page')!
  const w = await mountSuspended(A2uiSurface, { props: { surface }, ...mountOptions })
  await flushPromises()
  return { w, actions, surface, processor }
}

describe('hotel meta labels', () => {
  it('uses singular forms for one', () => {
    const en = createHotelMeta('en-GB')
    expect(en.t('minNights', { n: 1 })).toBe('Min. 1 night')
    expect(en.t('minNights', { n: 5 })).toBe('Min. 5 nights')
    expect(en.t('fromTotal', { price: '€90', n: 1 })).toBe('€90 for 1 night')
    expect(en.t('totalIncl', { n: 1 })).toBe('Total for 1 night, taxes included')
    expect(en.t('upTo', { n: 1 })).toBe('Up to 1 guest')
    expect(createHotelMeta('de-DE').t('minNights', { n: 1 })).toBe('Mind. 1 Nacht')
    expect(createHotelMeta('es-ES').t('totalIncl', { n: 1 })).toBe('Total por 1 noche, impuestos incluidos')
    expect(createHotelMeta('fr-FR').t('fromTotal', { price: '90 €', n: 1 })).toBe('90 € pour 1 nuit')
    expect(createHotelMeta('fr-FR').t('fromTotal', { price: '90 €', n: 2 })).toBe('90 € pour 2 nuits')
  })
})

describe('hotel components', () => {
  it('the notice claims AI only on composed pages (server-owned /personalization/ai)', async () => {
    const notice = (w: Awaited<ReturnType<typeof render>>['w']) => w.find('[data-a2ui-type="PersonalizationNotice"]')
    expect(notice((await render('family-de')).w).exists()).toBe(false)
    const composed = await render('family-de', undefined, { notice: true })
    expect(notice(composed.w).text()).toContain('Diese Seite wurde mit KI zusammengestellt')
    expect(notice(composed.w).text()).toContain('Standardseite anzeigen')
    composed.w.unmount()

    const standard = await render('family-de', d => void (d.personalization.ai = false), { notice: true })
    expect(notice(standard.w).text()).not.toContain('KI')
    // Neutral: the reason may be a search, viewed rooms, past stays or a campaign.
    expect(notice(standard.w).text()).toContain('Für Ihren Besuch ausgewählt')
    expect(notice(standard.w).text()).not.toContain('Standardseite anzeigen')
    standard.w.unmount()

    const cold = await render('cold-start', d => void Object.assign(d.personalization, { ai: false, signals: [] }), { notice: true })
    expect(notice(cold.w).exists()).toBe(false)
    cold.w.unmount()
  })

  it('drops image URLs that are not http(s) or data', async () => {
    const { w } = await render('family-de', (data) => {
      for (const asset of Object.values(data.assets)) asset.url = 'javascript:alert(1)'
      for (const room of data.rooms) room.photos = room.photos.map(p => ({ ...p, url: 'javascript:alert(1)' }))
    })
    expect(w.findAll('img').map(i => i.attributes('src'))).toEqual([])
    w.unmount()
  })

  it('keeps https image URLs', async () => {
    const { w } = await render('family-de')
    const srcs = w.findAll('img').map(i => i.attributes('src'))
    expect(srcs.length).toBeGreaterThan(0)
    expect(srcs.every(s => s?.startsWith('https://'))).toBe(true)
    w.unmount()
  })

  it('clickable offer cards work from the keyboard', async () => {
    const { w, actions } = await render('family-de')
    const offer = w.find('[data-a2ui-type="OfferCard"]')
    expect(offer.attributes('role')).toBe('button')
    await offer.trigger('keydown', { key: ' ' })
    await flushPromises()
    expect(actions.map(a => a.name)).toEqual(['viewOffer'])
    w.unmount()
  })

  it('room card lists its rates by board, lowest first, and books the rate clicked', async () => {
    const { w, actions, surface } = await render('family-de')
    const card = w.find('[data-a2ui-type="RoomCard"]')
    // The card holds buttons, so it is not a button itself.
    expect(card.attributes('role')).toBeUndefined()
    const room = (surface.dataModel.get('/rooms') as PageData['rooms'])[0]!
    const groups = card.findAll('[data-testid="board"]')
    expect(groups.map(g => g.attributes('data-board'))).toHaveLength(new Set(room.rates!.map(r => r.board)).size)
    expect(groups[0]!.text()).toContain('Niedrigster Tarif')
    expect(groups.slice(1).every(g => !g.text().includes('Niedrigster Tarif'))).toBe(true)
    expect(card.text()).toContain(createHotelMeta('de-DE').money(room.fromTotal!.amountCents))

    const rate = groups[1]!.findAll('[data-testid="rate"]')[0]!
    await rate.find('button').trigger('click')
    await flushPromises()
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      name: 'selectRoom',
      context: { roomId: room.id, choice: { ratePlanId: rate.attributes('data-plan'), board: groups[1]!.attributes('data-board') } }
    })
    w.unmount()
  })

  it('room card without a stay asks for dates instead of showing rates', async () => {
    const { w } = await render('couple-fr')
    const card = w.find('[data-a2ui-type="RoomCard"]')
    expect(card.findAll('[data-testid="rate"]')).toHaveLength(0)
    expect(card.text()).toContain('Choisissez vos dates pour voir les tarifs.')
    w.unmount()
  })

  it('does not show a discount that no price applies', async () => {
    const { w } = await render('family-de')
    expect(w.find('[data-a2ui-type="OfferCard"]').text()).not.toMatch(/−\d+%/)
    w.unmount()
  })

  it('search bar keeps edits as a draft and writes them to the data model on Search', async () => {
    const { w, surface, actions } = await render('family-de', undefined, { attachTo: document.body })
    await w.find('[data-a2ui-type="BookingWidget"] [aria-label^="Gäste"]').trigger('click')
    await flushPromises()
    // The popover content is teleported to the body.
    const adults = document.body.querySelector<HTMLInputElement>('[role="dialog"] input')!
    adults.value = '3'
    adults.dispatchEvent(new Event('input'))
    adults.dispatchEvent(new Event('blur'))
    await flushPromises()
    // Not searched yet: the page data still describes the searched stay.
    expect((surface.dataModel.get('/booking') as PageData['booking']).adults).toBe(2)
    expect(w.find('[data-testid="guests"]').text()).toBe('3 Erwachsene, 2 Kinder')
    await w.find('[data-a2ui-type="BookingWidget"] form').trigger('submit')
    await flushPromises()
    expect(actions.map(a => a.name)).toEqual(['searchAvailability'])
    expect((actions[0]!.context as { booking: PageData['booking'] }).booking.adults).toBe(3)
    expect((surface.dataModel.get('/booking') as PageData['booking']).adults).toBe(3)
    w.unmount()
  })

  it('search bar shows the stay and the party, and searches it', async () => {
    const { w, actions } = await render('family-de')
    const bar = w.find('[data-a2ui-type="BookingWidget"]')
    expect(bar.find('[data-testid="dates"]').text()).toMatch(/2\. Aug\. – .*9\. Aug\. · 7 Nächte/)
    expect(bar.find('[data-testid="guests"]').text()).toBe('2 Erwachsene, 2 Kinder')
    // Short forms for the docked pill in the header (hidden from assistive tech).
    const short = bar.findAll('[data-part="short"]').map(s => s.text())
    expect(short[0]).toMatch(/^2\.\s?–\s?9\. Aug\.$/)
    expect(short[1]).toBe('2 + 2')
    // Inline until it scrolls under the header (no layout here, so never docked).
    expect(bar.find('form').attributes('data-docked')).toBeUndefined()
    await bar.find('form').trigger('submit')
    await flushPromises()
    expect(actions.map(a => a.name)).toEqual(['searchAvailability'])
    w.unmount()
  })

  it('search bar blocks search on reversed dates', async () => {
    const reversed = await render('family-de', (data) => {
      data.booking.checkOut = '2027-08-01'
    })
    expect(reversed.w.find('[data-a2ui-type="BookingWidget"] button[type="submit"]').attributes('disabled')).toBeDefined()
    reversed.w.unmount()
  })

  it('lays the page out with the search under the hero and a side panel', async () => {
    const { w } = await render('business-madrid')
    const root = w.find('[data-a2ui-id="root"]')
    const top = root.element.children
    expect([...top].map(e => (e as HTMLElement).dataset.a2uiType)).toEqual(['HotelHero', 'BookingWidget', 'BookingLayout'])
    const aside = w.find('[data-a2ui-type="BookingLayout"] aside')
    expect(aside.findAll('[data-a2ui-type]').map(e => e.attributes('data-a2ui-type'))).toEqual(['RateSummary', 'LocalInfo', 'TrustBar'])
    expect(w.find('[data-a2ui-type="BookingLayout"] [data-slot="main"] [data-a2ui-type="RoomList"]').exists()).toBe(true)
    w.unmount()
  })

  it('reservation summary shows the stay, the hotel times and the chosen rate', async () => {
    const { w, surface } = await render('business-madrid')
    const data = surface.dataModel.get('/') as PageData
    const text = w.find('[data-a2ui-type="RateSummary"]').text()
    expect(text).toContain(data.hotel.checkInTime)
    expect(text).toContain(data.hotel.checkOutTime)
    expect(text).toContain(data.hotel.phone)
    expect(text).toContain(data.quote!.roomName)
    expect(text).toContain(createHotelMeta('es-ES').money(data.quote!.totalCents))
    w.unmount()
  })

  it('reservation summary shows the stay the quote was priced for, not later edits', async () => {
    const { w, surface } = await render('business-madrid')
    const before = w.find('[data-a2ui-type="RateSummary"]').text()
    const booking = surface.dataModel.get('/booking') as PageData['booking']
    surface.dataModel.set('/booking', { ...booking, adults: 4, checkOut: '2027-08-12' })
    await flushPromises()
    const after = w.find('[data-a2ui-type="RateSummary"]').text()
    expect(after).toBe(before)
    expect(after).not.toContain('4 adultos')
    w.unmount()
  })

  it('reservation summary without a quote asks for a room and rate', async () => {
    const { w } = await render('business-madrid', (data) => {
      data.quote = undefined
    })
    const summary = w.find('[data-a2ui-type="RateSummary"]')
    expect(summary.text()).toContain('Elige habitación y tarifa para continuar')
    expect(summary.find('button').exists()).toBe(false)
    w.unmount()
  })

  // A visitor who arrives without dates chooses a room after the page is drawn:
  // the summary must already be there to show the quote and Continue.
  it.each([
    ['cold-start', 'Choose a room and rate to continue', 'Continue'],
    ['family-de', 'Wählen Sie Zimmer und Tarif, um fortzufahren', 'Weiter'],
    ['couple-fr', 'Choisissez', 'Continuer']
  ] as const)('%s: a page drawn before any dates shows the summary, then Continue once a room is chosen', async (persona, empty, cta) => {
    const { w, surface, processor } = await render(persona, (data) => {
      data.quote = undefined
      data.booking = { ...data.booking, checkIn: '', checkOut: '' }
    })
    expect(w.find('[data-a2ui-type="RateSummary"]').text()).toContain(empty)
    // What the server answers when the visitor clicks Book on a room card.
    const booking = { checkIn: '2027-08-10', checkOut: '2027-08-14', adults: 2, children: [] }
    const roomId = (surface.dataModel.get('/rooms') as PageData['rooms'])[0]!.id
    const chosen = BOOKING_ACTIONS.run('selectRoom', { roomId, booking }, { basis: pageBasis(getPersona(persona).input), caller: 'a2ui' })
    processor.processMessages(chosen.messages as never)
    await flushPromises()
    const summary = w.find('[data-a2ui-type="RateSummary"]')
    expect(summary.text()).toContain((chosen.output as { quote: { roomName: string } }).quote.roomName)
    expect(summary.find('button').text()).toContain(cta)
    w.unmount()
  })

  it('rate summary says free cancellation even when the hours are unknown', async () => {
    const { w } = await render('business-madrid', (data) => {
      data.quote!.freeCancellationHours = undefined
    })
    const text = w.find('[data-a2ui-type="RateSummary"]').text()
    expect(text).toContain('Cancelación gratuita')
    expect(text).not.toContain('No reembolsable')
    w.unmount()
  })
})
