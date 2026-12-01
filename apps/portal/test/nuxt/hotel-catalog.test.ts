import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { MessageProcessor } from '@a2ui/web_core'
import { A2uiSurface, type A2uiFallbacks } from '~/a2ui'
import { hotelCatalog } from '~/a2ui/catalog/hotel'
import { HOTEL_CATALOG_ID } from '#shared/a2ui/hotel-catalog'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'

describe('hotel catalog rendering (hand-written persona surfaces)', () => {
  it('uses the hotel catalog id', () => {
    expect(hotelCatalog.id).toBe(HOTEL_CATALOG_ID)
  })

  it('the processor rejects a surface whose facts are written as literals', () => {
    const { messages } = PERSONA_SURFACES['family-de']()
    const tampered = structuredClone(messages) as Array<{ createSurface: { components: Array<Record<string, unknown>> } }>
    const card = tampered[0]!.createSurface.components.find(c => c.id === 'offer_card')!
    card.offer = { name: 'Fake deal', price: 1 }
    const errors: unknown[] = []
    const processor = new MessageProcessor([hotelCatalog], undefined, {
      unifiedOutbound: true,
      outboundListener: (msg) => {
        if ('error' in msg) errors.push(msg)
      }
    })
    try {
      processor.processMessages(tampered as never)
    } catch (err) {
      errors.push(err)
    }
    expect(errors.length).toBeGreaterThan(0)
  })

  it.each(Object.keys(PERSONA_SURFACES))('%s renders with no errors and data-bound facts', async (persona) => {
    const { messages, data } = PERSONA_SURFACES[persona as keyof typeof PERSONA_SURFACES]()
    const errors: unknown[] = []
    const processor = new MessageProcessor([hotelCatalog], undefined, {
      unifiedOutbound: true,
      outboundListener: (msg) => {
        if ('error' in msg) errors.push(msg)
      }
    })
    processor.processMessages(messages as never)
    expect(errors).toEqual([])

    const fallbackErrors: string[] = []
    const fallbacks: A2uiFallbacks = { error: (info) => {
      fallbackErrors.push(`${info.componentId}: ${info.error.type}`)
      return null
    } }
    const surface = processor.getSurface('page')!
    const w = await mountSuspended(A2uiSurface, { props: { surface, fallbacks } })
    await flushPromises()
    expect(fallbackErrors).toEqual([])

    const text = w.text()
    expect(text).toContain(data.hotel.name)
    // No personalisation notice, for now.
    expect(w.find('[data-a2ui-type="PersonalizationNotice"]').exists()).toBe(false)
    // Prices on the page are exactly the tool prices, formatted for the locale.
    for (const room of data.rooms.filter(r => r.fromTotal)) {
      const price = new Intl.NumberFormat(data.meta.locale, { style: 'currency', currency: data.meta.currency, maximumFractionDigits: 0 }).format(room.fromTotal!.amountCents / 100)
      expect(text.replace(/\s/g, ' ')).toContain(price.replace(/\s/g, ' '))
    }
    for (const offer of data.offers) expect(text).toContain(offer.name)
    w.unmount()
  })
})
