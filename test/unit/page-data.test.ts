import { describe, expect, it } from 'vitest'
import { buildPageData } from '../../server/a2ui/page-data'
import { quoteRates } from '../../server/tools'

const FAMILY = {
  hotelId: 'uai-mallorca-family',
  locale: 'de-DE',
  stay: { checkIn: '2027-08-02', checkOut: '2027-08-09', adults: 2, children: [5, 9] },
  signals: ['Your search: 2 adults, 2 children, 7 nights in August']
}

describe('buildPageData', () => {
  it('builds the data model from tool results only', () => {
    const data = buildPageData(FAMILY)
    expect(data.meta).toEqual({ locale: 'de-DE', currency: 'EUR' })
    expect(data.hotel.name).toBe('UAI Alcúdia Family Resort')
    expect(data.booking).toEqual({ checkIn: '2027-08-02', checkOut: '2027-08-09', adults: 2, children: [5, 9] })
    expect(data.personalization.signals).toEqual(FAMILY.signals)
    expect(Object.keys(data.assets)).toContain('mallorca-hero-pool')
    expect(data.reviews.length).toBeGreaterThan(0)
    expect(data.weather?.date).toBe('2027-08-02')
  })

  it('lists only rooms that fit the party, priced from the cheapest quote', () => {
    const data = buildPageData(FAMILY)
    expect(data.rooms.length).toBeGreaterThan(0)
    for (const room of data.rooms) {
      expect(room.maxOccupancy).toBeGreaterThanOrEqual(4)
      const cheapest = Math.min(...quoteRates({ hotelId: FAMILY.hotelId, roomId: room.id, ...FAMILY.stay }).map(q => q.totalCents))
      expect(room.fromTotal).toEqual({ amountCents: cheapest, nights: 7 })
      expect(room.photos.every(p => p.url && p.alt)).toBe(true)
    }
  })

  it('quotes the first room on the flexible plan for RateSummary', () => {
    const data = buildPageData(FAMILY)
    expect(data.quote?.ratePlanId).toBe('flex')
    expect(data.quote?.freeCancellation).toBe(true)
    expect(data.quote?.roomName).toBe(data.rooms[0]!.name)
  })

  it('without a stay shows every room unpriced and no quote', () => {
    const data = buildPageData({ hotelId: 'uai-sevilla-centro', locale: 'en-GB', signals: [] })
    expect(data.rooms.length).toBe(2)
    expect(data.rooms.every(r => r.fromTotal === undefined)).toBe(true)
    expect(data.quote).toBeUndefined()
    expect(data.booking).toEqual({ checkIn: '', checkOut: '', adults: 2, children: [] })
  })

  it('only offers valid for the stay', () => {
    const data = buildPageData(FAMILY)
    expect(data.offers.map(o => o.id)).toContain('mallorca-half-board-family')
    expect(data.offers.map(o => o.id)).not.toContain('mallorca-kids-stay-free')
  })
})
