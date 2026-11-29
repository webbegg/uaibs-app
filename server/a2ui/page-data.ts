// Builds a hotel page's data model from tool results only. This is the
// "data injection" step: every fact a hotel-catalog component shows comes
// from here, so the LLM never needs to (and is not allowed to) write one.
import type { ChoiceView, PageData, QuoteView, RateView, RoomView } from '../../shared/hotel/page-data'
import { HOTELS, ROOMS } from '../mocks/network'
import {
  findAssets,
  getWeather,
  listExperiences,
  listOffers,
  listReviews,
  quoteRates,
  searchAvailability
} from '../tools'

export interface PageDataInput {
  hotelId: string
  locale: string
  stay?: { checkIn: string, checkOut: string, adults: number, children: number[] }
  /** "Why you see this" lines (from intent inference). */
  signals: string[]
}

function cheapestFlex(hotelId: string, roomId: string, stay: NonNullable<PageDataInput['stay']>) {
  const flex = quoteRates({ hotelId, roomId, ...stay }).filter(q => q.ratePlanId === 'flex')
  return flex.reduce((a, b) => (b.totalCents < a.totalCents ? b : a))
}

/** The visitor asked for a rate the hotel does not sell for this room and stay. */
export class RateNotSoldError extends Error {}

/**
 * The RateSummary quote for one room: the rate the visitor chose, or its
 * cheapest flexible rate. Throws RateNotSoldError when the chosen rate is
 * not sold.
 */
export function quoteFor(hotelId: string, roomId: string, stay: NonNullable<PageDataInput['stay']>, choice: ChoiceView = {}): QuoteView {
  let q = cheapestFlex(hotelId, roomId, stay)
  if (choice.ratePlanId || choice.board) {
    const chosen = quoteRates({ hotelId, roomId, ...stay }).find(r => r.ratePlanId === choice.ratePlanId && r.board === choice.board)
    if (!chosen) throw new RateNotSoldError(`the chosen rate is not sold for room "${roomId}"`)
    q = chosen
  }
  return {
    roomId,
    roomName: ROOMS.find(r => r.id === roomId)!.name,
    ratePlanId: q.ratePlanId,
    ratePlanName: q.ratePlanName,
    board: q.board,
    nights: q.nights,
    totalCents: q.totalCents,
    freeCancellation: q.freeCancellation,
    freeCancellationHours: q.freeCancellationHours,
    stay: { checkIn: stay.checkIn, checkOut: stay.checkOut, adults: stay.adults, children: [...stay.children] }
  }
}

export function buildPageData(input: PageDataInput): PageData {
  const hotel = HOTELS.find(h => h.id === input.hotelId)
  if (!hotel) throw new Error(`unknown hotel "${input.hotelId}"`)
  const { stay } = input
  const assets = findAssets({ hotelId: hotel.id })
  const roomFacts = (id: string) => {
    const room = ROOMS.find(r => r.id === id)!
    return { sizeM2: room.sizeM2, amenities: [...room.amenities] }
  }
  const ratesFor = (roomId: string, s: NonNullable<PageDataInput['stay']>): RateView[] =>
    quoteRates({ hotelId: hotel.id, roomId, ...s }).map(q => ({
      ratePlanId: q.ratePlanId,
      ratePlanName: q.ratePlanName,
      board: q.board,
      nights: q.nights,
      totalCents: q.totalCents,
      freeCancellation: q.freeCancellation,
      ...(q.freeCancellationHours === undefined ? {} : { freeCancellationHours: q.freeCancellationHours })
    }))
  // A room shows its own photos first, then the hotel's (hero first).
  const photosFor = (roomId: string) => {
    const own = assets.filter(a => a.tags.includes(roomId))
    const hotelShots = assets.filter(a => !a.tags.includes('room')).sort((a, b) => Number(b.tags.includes('hero')) - Number(a.tags.includes('hero')))
    return [...own, ...hotelShots].slice(0, 3).map(a => ({ url: a.url, alt: a.alt }))
  }

  let rooms: RoomView[]
  if (stay) {
    rooms = searchAvailability({ hotelId: hotel.id, ...stay }).map((r) => {
      // The card lists every rate, so "from" is the lowest of them. The
      // default quote (cheapest flexible) is one of the listed rates.
      const rates = ratesFor(r.roomId, stay)
      const best = rates.reduce((a, b) => (b.totalCents < a.totalCents ? b : a))
      return {
        id: r.roomId,
        name: r.name,
        maxOccupancy: r.maxOccupancy,
        adultsOnly: r.adultsOnly,
        tags: r.tags,
        ...roomFacts(r.roomId),
        photos: photosFor(r.roomId),
        fromTotal: { amountCents: best.totalCents, nights: best.nights },
        unitsLeft: r.unitsLeft,
        rates
      }
    })
  } else {
    // No stay yet: show the rooms, unpriced (a price needs dates and a party).
    rooms = searchAvailability({ hotelId: hotel.id, checkIn: '2027-01-12', checkOut: '2027-01-13', adults: 1, children: [] })
      .map(r => ({ id: r.roomId, name: r.name, maxOccupancy: r.maxOccupancy, adultsOnly: r.adultsOnly, tags: r.tags, ...roomFacts(r.roomId), photos: photosFor(r.roomId) }))
  }

  const first = rooms[0]

  const weather = getWeather({ hotelId: hotel.id, date: stay?.checkIn ?? '2027-06-01' })

  return {
    meta: { locale: input.locale, currency: 'EUR' },
    hotel: { id: hotel.id, name: hotel.name, city: hotel.city, address: hotel.address, phone: hotel.phone, checkInTime: hotel.checkInTime, checkOutTime: hotel.checkOutTime },
    assets: Object.fromEntries(assets.map(a => [a.id, { url: a.url, alt: a.alt }])),
    booking: stay ? { ...stay, children: [...stay.children] } : { checkIn: '', checkOut: '', adults: 2, children: [] },
    // No discount: no tool applies one to a price yet, so showing it would
    // be a claim the page cannot back.
    offers: listOffers({ hotelId: hotel.id, checkIn: stay?.checkIn, checkOut: stay?.checkOut })
      .map(o => ({ id: o.id, name: o.name, includes: o.includes, validTo: o.validTo, minNights: o.minNights, board: o.board })),
    rooms,
    experiences: listExperiences({ hotelId: hotel.id })
      .map(x => ({ id: x.id, name: x.name, durationMin: x.durationMin, tags: x.tags, price: x.priceCents === undefined ? undefined : { amountCents: x.priceCents } })),
    reviews: listReviews({ hotelId: hotel.id }),
    weather: { city: hotel.city, date: weather.date, tempC: weather.tempC, condition: weather.condition },
    quote: stay && first ? quoteFor(hotel.id, first.id, stay) : undefined,
    choice: {},
    personalization: { signals: [...input.signals], ai: false }
  }
}
