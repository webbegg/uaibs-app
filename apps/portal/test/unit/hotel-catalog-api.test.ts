import { describe, expect, it } from 'vitest'
import {
  HOTEL_CATALOG_ID,
  HOTEL_COMPONENT_APIS,
  hotelCatalogApi
} from '../../shared/a2ui/hotel-catalog'

const api = (name: string) => HOTEL_COMPONENT_APIS.find(a => a.name === name)!
const bind = (path: string) => ({ path })

describe('hotel catalog API', () => {
  it('declares the hotel components on top of the basic catalog', () => {
    expect(hotelCatalogApi.id).toBe(HOTEL_CATALOG_ID)
    expect(HOTEL_COMPONENT_APIS.map(a => a.name)).toEqual([
      'HotelHero', 'BookingWidget', 'OfferCard', 'RoomCard', 'ExperienceCard',
      'OfferGrid', 'RoomList', 'ExperienceGrid', 'ReviewHighlights', 'TrustBar',
      'LocalInfo', 'PersonalizationNotice', 'RateSummary', 'BookingLayout'
    ])
    for (const basic of ['Text', 'Column', 'Row', 'Button', 'Card']) {
      expect(hotelCatalogApi.components.has(basic)).toBe(true)
    }
  })

  it('exports a JSON catalog document for the agent prompt', () => {
    const doc = hotelCatalogApi.toJson() as { components?: Record<string, unknown> }
    const json = JSON.stringify(doc)
    expect(json).toContain('HotelHero')
    expect(json).toContain('PersonalizationNotice')
  })

  it('accepts facts only as data bindings, never as literals', () => {
    expect(api('OfferCard').schema.safeParse({ offer: bind('.'), pitch: 'Half board for everyone' }).success).toBe(true)
    // An LLM writing the offer (and its price) inline is rejected.
    expect(api('OfferCard').schema.safeParse({ offer: { name: 'Deal', price: 99 }, pitch: 'x' }).success).toBe(false)
    expect(api('RoomCard').schema.safeParse({ room: { name: 'Suite' } }).success).toBe(false)
    expect(api('RateSummary').schema.safeParse({ quote: { totalCents: 100 } }).success).toBe(false)
    expect(api('HotelHero').schema.safeParse({ headline: 'Hi', hotel: bind('/hotel'), asset: 'https://evil.example/x.jpg' }).success).toBe(false)
    expect(api('HotelHero').schema.safeParse({ headline: 'Hi', hotel: { name: 'Hotel' }, asset: bind('/assets/a') }).success).toBe(false)
  })

  it('caps the length of LLM-written copy', () => {
    const ok = { headline: 'Summer the kids will remember', hotel: bind('/hotel'), asset: bind('/assets/mallorca_hero_pool') }
    expect(api('HotelHero').schema.safeParse(ok).success).toBe(true)
    expect(api('HotelHero').schema.safeParse({ ...ok, headline: 'x'.repeat(200) }).success).toBe(false)
    expect(api('OfferCard').schema.safeParse({ offer: bind('.'), pitch: 'x'.repeat(500) }).success).toBe(false)
  })

  it('restricts enums and rejects unknown props', () => {
    const hero = { headline: 'Hi', hotel: bind('/hotel'), asset: bind('/assets/a') }
    expect(api('HotelHero').schema.safeParse({ ...hero, mood: 'sunny' }).success).toBe(true)
    expect(api('HotelHero').schema.safeParse({ ...hero, mood: 'scary' }).success).toBe(false)
    expect(api('HotelHero').schema.safeParse({ ...hero, price: bind('/x') }).success).toBe(false)
  })

  it('lets TrustBar show free cancellation only from rate data', () => {
    expect(api('TrustBar').schema.safeParse({ badges: ['bestPrice', 'securePayment'] }).success).toBe(true)
    expect(api('TrustBar').schema.safeParse({ badges: ['freeCancellation'] }).success).toBe(false)
    expect(api('TrustBar').schema.safeParse({ badges: [], freeCancellation: bind('/quote/freeCancellation') }).success).toBe(true)
  })

  it('PersonalizationNotice takes the signals from data, not from copy', () => {
    expect(api('PersonalizationNotice').schema.safeParse({ signals: bind('/personalization/signals') }).success).toBe(true)
    expect(api('PersonalizationNotice').schema.safeParse({ signals: ['you are rich'] }).success).toBe(false)
  })
})
