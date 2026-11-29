import { describe, expect, it } from 'vitest'
import { buildPageData } from '../../server/a2ui/page-data'
import { quoteRates } from '../../server/tools'
import { ASSETS, ROOMS } from '../../server/mocks/network'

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
    expect(Object.keys(data.assets)).toContain('mallorca_hero_pool')
    expect(data.reviews.length).toBeGreaterThan(0)
    expect(data.weather?.date).toBe('2027-08-02')
  })

  it('lists only rooms that fit the party, "from" their lowest rate', () => {
    const data = buildPageData(FAMILY)
    expect(data.rooms.length).toBeGreaterThan(0)
    for (const room of data.rooms) {
      expect(room.maxOccupancy).toBeGreaterThanOrEqual(4)
      const all = quoteRates({ hotelId: FAMILY.hotelId, roomId: room.id, ...FAMILY.stay })
      // The card lists every rate, so "from" must be the lowest of them.
      expect(room.fromTotal).toEqual({ amountCents: Math.min(...all.map(q => q.totalCents)), nights: 7 })
      expect(room.photos.every(p => p.url && p.alt)).toBe(true)
    }
  })

  it('carries the hotel facts the reservation summary shows', () => {
    const { hotel } = buildPageData(FAMILY)
    expect(hotel).toMatchObject({ checkInTime: '15:00', checkOutTime: '11:00' })
    expect(hotel.address).toMatch(/Alcúdia/)
    expect(hotel.phone).toMatch(/^\+34/)
  })

  it('gives each room its size, amenities, free units and every rate for the stay', () => {
    const data = buildPageData(FAMILY)
    for (const room of data.rooms) {
      expect(room.sizeM2).toBeGreaterThan(0)
      expect(room.amenities.length).toBeGreaterThan(0)
      expect(room.unitsLeft).toBeGreaterThan(0)
      const quotes = quoteRates({ hotelId: FAMILY.hotelId, roomId: room.id, ...FAMILY.stay })
      expect(room.rates).toHaveLength(quotes.length)
      expect(room.rates!.map(r => `${r.board}:${r.ratePlanId}:${r.totalCents}`).sort())
        .toEqual(quotes.map(q => `${q.board}:${q.ratePlanId}:${q.totalCents}`).sort())
    }
    expect(data.choice).toEqual({})
  })

  it('shows each room its own photos first', () => {
    const data = buildPageData(FAMILY)
    const firsts = data.rooms.map(r => r.photos[0]!.url)
    expect(new Set(firsts).size).toBe(firsts.length)
  })

  it('uses licensed stock photos with credits, no placeholders', () => {
    for (const asset of ASSETS) {
      expect(asset.url).toMatch(/^https:\/\/images\.pexels\.com\/photos\/\d+\//)
      expect(asset.credit).toMatch(/^Photo by .+ on Pexels \(https:\/\/www\.pexels\.com\/photo\/\d+\/\)$/)
    }
    for (const room of ROOMS) expect(ASSETS.some(a => a.tags.includes(room.id)), room.id).toBe(true)
  })

  it('has no rates or free units without a stay', () => {
    const data = buildPageData({ ...FAMILY, stay: undefined })
    for (const room of data.rooms) {
      expect(room.rates).toBeUndefined()
      expect(room.unitsLeft).toBeUndefined()
      expect(room.sizeM2).toBeGreaterThan(0)
    }
  })

  it('quotes the first room at its cheapest flexible rate, one of the rates its card lists', () => {
    const data = buildPageData(FAMILY)
    expect(data.quote?.ratePlanId).toBe('flex')
    expect(data.quote?.freeCancellation).toBe(true)
    expect(data.quote?.roomName).toBe(data.rooms[0]!.name)
    // The quote names the stay it was priced for, so nothing shows it next to another one.
    expect(data.quote?.stay).toEqual(FAMILY.stay)
    const flex = data.rooms[0]!.rates!.filter(r => r.ratePlanId === 'flex')
    expect(data.quote?.totalCents).toBe(Math.min(...flex.map(r => r.totalCents)))
  })

  it('does not pass offer discounts that no price applies', () => {
    const data = buildPageData(FAMILY)
    expect(data.offers.every(o => !('discountPct' in o))).toBe(true)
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
