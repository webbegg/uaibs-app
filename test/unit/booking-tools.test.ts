import { describe, expect, it } from 'vitest'
import {
  ToolError,
  findAssets,
  getWeather,
  listExperiences,
  listHotels,
  listOffers,
  quoteRates,
  searchAvailability
} from '../../server/tools'

const FAMILY_STAY = { hotelId: 'uai-mallorca-family', checkIn: '2027-08-02', checkOut: '2027-08-09', adults: 2, children: [5, 9] }

describe('listHotels', () => {
  it('lists the network and filters by tag', () => {
    expect(listHotels().length).toBeGreaterThanOrEqual(4)
    expect(listHotels({ tags: ['family'] }).map(h => h.id)).toEqual(['uai-mallorca-family'])
  })
})

describe('searchAvailability', () => {
  it('returns rooms that fit the party, with units left', () => {
    const rooms = searchAvailability(FAMILY_STAY)
    expect(rooms.length).toBeGreaterThan(0)
    for (const r of rooms) {
      expect(r.maxOccupancy).toBeGreaterThanOrEqual(4)
      expect(r.unitsLeft).toBeGreaterThan(0)
    }
    expect(rooms.map(r => r.roomId)).toContain('mallorca-family-suite')
  })

  it('never offers adults-only rooms to a party with children', () => {
    const rooms = searchAvailability({ hotelId: 'uai-costabrava-spa', checkIn: '2027-06-04', checkOut: '2027-06-06', adults: 2, children: [7] })
    expect(rooms).toEqual([])
  })

  it('is deterministic', () => {
    expect(searchAvailability(FAMILY_STAY)).toEqual(searchAvailability(FAMILY_STAY))
  })

  it('rejects bad stays and unknown hotels', () => {
    expect(() => searchAvailability({ ...FAMILY_STAY, checkOut: FAMILY_STAY.checkIn })).toThrow(ToolError)
    expect(() => searchAvailability({ ...FAMILY_STAY, checkIn: '2027-02-30' })).toThrow(ToolError)
    expect(() => searchAvailability({ ...FAMILY_STAY, hotelId: 'nope' })).toThrow(ToolError)
    expect(() => searchAvailability({ ...FAMILY_STAY, adults: 0 })).toThrow(ToolError)
  })
})

describe('quoteRates', () => {
  it('prices each rate plan for the whole stay in integer cents', () => {
    const quotes = quoteRates({ ...FAMILY_STAY, roomId: 'mallorca-family-suite' })
    expect(quotes.length).toBeGreaterThan(1)
    for (const q of quotes) {
      expect(q.nights).toBe(7)
      expect(q.currency).toBe('EUR')
      expect(Number.isInteger(q.totalCents)).toBe(true)
      expect(q.totalCents).toBeGreaterThan(0)
    }
  })

  it('states cancellation terms as data, from the rate plan', () => {
    const quotes = quoteRates({ ...FAMILY_STAY, roomId: 'mallorca-family-suite' })
    const flex = quotes.find(q => q.ratePlanId === 'flex')!
    const nonRef = quotes.find(q => q.ratePlanId === 'non-refundable')!
    expect(flex.freeCancellation).toBe(true)
    expect(nonRef.freeCancellation).toBe(false)
    expect(nonRef.totalCents).toBeLessThan(flex.totalCents)
  })

  it('adds board per guest and night', () => {
    const quotes = quoteRates({ ...FAMILY_STAY, roomId: 'mallorca-family-suite' })
    const ro = quotes.find(q => q.ratePlanId === 'flex' && q.board === 'RO')!
    const hb = quotes.find(q => q.ratePlanId === 'flex' && q.board === 'HB')!
    expect(hb.totalCents - ro.totalCents).toBe(hb.boardCentsPerGuestNight * 4 * 7)
  })

  it('prices high season above low season for the same room', () => {
    const stay = { hotelId: 'uai-mallorca-family', adults: 2, children: [], roomId: 'mallorca-family-suite' }
    const aug = quoteRates({ ...stay, checkIn: '2027-08-02', checkOut: '2027-08-03' })[0]!
    const nov = quoteRates({ ...stay, checkIn: '2027-11-02', checkOut: '2027-11-03' })[0]!
    expect(aug.totalCents).toBeGreaterThan(nov.totalCents)
  })

  it('rejects a room that does not belong to the hotel', () => {
    expect(() => quoteRates({ ...FAMILY_STAY, roomId: 'madrid-executive' })).toThrow(ToolError)
  })
})

describe('listOffers', () => {
  it('returns only offers valid for the stay', () => {
    const offers = listOffers({ hotelId: 'uai-mallorca-family', checkIn: '2027-08-02', checkOut: '2027-08-09' })
    expect(offers.map(o => o.id)).toContain('mallorca-half-board-family')
    for (const o of offers) {
      expect(o.validFrom <= '2027-08-02').toBe(true)
      expect(o.validTo >= '2027-08-09').toBe(true)
    }
  })

  it('applies minimum nights', () => {
    const short = listOffers({ hotelId: 'uai-mallorca-family', checkIn: '2027-08-02', checkOut: '2027-08-03' })
    expect(short.map(o => o.id)).not.toContain('mallorca-half-board-family')
  })
})

describe('findAssets / listExperiences / getWeather', () => {
  it('finds assets by tag, each with alt text and a real-photo source flag', () => {
    const assets = findAssets({ hotelId: 'uai-mallorca-family', tags: ['kids'] })
    expect(assets.length).toBeGreaterThan(0)
    for (const a of assets) {
      expect(a.tags).toContain('kids')
      expect(a.alt.length).toBeGreaterThan(0)
      expect(a.aiGenerated).toBe(false)
    }
  })

  it('lists experiences by tag', () => {
    const xs = listExperiences({ hotelId: 'uai-costabrava-spa', tags: ['gastronomy'] })
    expect(xs.map(x => x.id)).toContain('costabrava-tasting-menu')
  })

  it('returns deterministic weather for a hotel and date', () => {
    const w = getWeather({ hotelId: 'uai-mallorca-family', date: '2027-08-02' })
    expect(w).toEqual(getWeather({ hotelId: 'uai-mallorca-family', date: '2027-08-02' }))
    expect(w.tempC).toBeGreaterThan(25)
    expect(['sunny', 'cloudy', 'rain']).toContain(w.condition)
  })
})
