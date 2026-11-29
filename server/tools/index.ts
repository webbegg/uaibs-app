// Deterministic booking tools over the mock network. They are the only source
// of facts (prices, availability, terms, image URLs) for the page: the
// composer reads their results and the page shows them through `dataModel`.
//
// Pricing never takes the visitor profile as input: everyone gets the same
// price for the same stay (no personalised prices).
import {
  ASSETS,
  BOARD_CENTS,
  EXPERIENCES,
  HIGH_SEASON_FACTOR,
  HOTELS,
  OFFERS,
  RATE_PLANS,
  REVIEWS,
  ROOMS,
  STOP_SALES,
  type Asset,
  type Board,
  type Experience,
  type Hotel,
  type Offer,
  type Review,
  type Room
} from '../mocks/network'

export class ToolError extends Error {
  constructor(public readonly code: 'NOT_FOUND' | 'INVALID_INPUT', message: string) {
    super(message)
    this.name = 'ToolError'
  }
}

export interface Stay {
  hotelId: string
  checkIn: string
  checkOut: string
  adults: number
  children: number[]
}

const DAY_MS = 86_400_000

function parseDate(value: string, field: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Number.NaN
  if (!m || new Date(t).toISOString().slice(0, 10) !== value) {
    throw new ToolError('INVALID_INPUT', `${field} must be a real date as YYYY-MM-DD, got "${value}"`)
  }
  return t
}

/** Each night of the stay as a UTC timestamp. */
function nightsOf(stay: Pick<Stay, 'checkIn' | 'checkOut'>): number[] {
  const from = parseDate(stay.checkIn, 'checkIn')
  const to = parseDate(stay.checkOut, 'checkOut')
  if (to <= from) throw new ToolError('INVALID_INPUT', 'checkOut must be after checkIn')
  const nights = (to - from) / DAY_MS
  if (nights > 30) throw new ToolError('INVALID_INPUT', 'stays are limited to 30 nights')
  return Array.from({ length: nights }, (_, i) => from + i * DAY_MS)
}

function hotel(hotelId: string): Hotel {
  const h = HOTELS.find(x => x.id === hotelId)
  if (!h) throw new ToolError('NOT_FOUND', `unknown hotel "${hotelId}"`)
  return h
}

function checkParty(stay: Pick<Stay, 'adults' | 'children'>): void {
  if (!Number.isInteger(stay.adults) || stay.adults < 1) throw new ToolError('INVALID_INPUT', 'at least one adult is required')
  if (stay.children.some(age => !Number.isInteger(age) || age < 0 || age > 17)) throw new ToolError('INVALID_INPUT', 'children ages must be 0-17')
}

function fits(room: Room, stay: Pick<Stay, 'adults' | 'children'>): boolean {
  return stay.adults + stay.children.length <= room.maxOccupancy && !(room.adultsOnly && stay.children.length > 0)
}

function hasAnyTag(item: { tags: string[] }, tags?: string[]): boolean {
  return !tags?.length || tags.some(t => item.tags.includes(t))
}

/** Stable 32-bit FNV-1a hash: mock occupancy and weather without randomness. */
function hash(text: string): number {
  let h = 0x811C9DC5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function monthOf(t: number): number {
  return new Date(t).getUTCMonth() + 1
}

function isHighSeason(h: Hotel, night: number): boolean {
  return h.highSeason.includes(monthOf(night))
}

export function listHotels(input: { tags?: string[] } = {}): Hotel[] {
  return HOTELS.filter(h => hasAnyTag(h, input.tags))
}

export interface AvailableRoom {
  roomId: string
  hotelId: string
  name: string
  maxOccupancy: number
  adultsOnly: boolean
  /** Lowest number of free units over the nights of the stay. */
  unitsLeft: number
  tags: string[]
}

export function searchAvailability(stay: Stay): AvailableRoom[] {
  const h = hotel(stay.hotelId)
  checkParty(stay)
  const nights = nightsOf(stay)
  return ROOMS
    .filter(r => r.hotelId === h.id && fits(r, stay))
    .map((r) => {
      const unitsLeft = Math.min(...nights.map((night) => {
        const day = new Date(night).toISOString().slice(0, 10)
        if (STOP_SALES.some(s => s.roomId === r.id && s.from <= day && day < s.to)) return 0
        // Mock occupancy between 50-95% in high season and 20-70% otherwise.
        const [lo, hi] = isHighSeason(h, night) ? [0.5, 0.95] : [0.2, 0.7]
        const rate = lo + (hash(`${r.id}:${night}`) % 1000) / 1000 * (hi - lo)
        return r.units - Math.floor(r.units * rate)
      }))
      return { roomId: r.id, hotelId: r.hotelId, name: r.name, maxOccupancy: r.maxOccupancy, adultsOnly: r.adultsOnly, unitsLeft, tags: r.tags }
    })
    .filter(r => r.unitsLeft > 0)
}

export interface RateQuote {
  hotelId: string
  roomId: string
  ratePlanId: 'flex' | 'non-refundable'
  ratePlanName: string
  board: Board
  boardCentsPerGuestNight: number
  nights: number
  totalCents: number
  currency: 'EUR'
  freeCancellation: boolean
  freeCancellationHours?: number
}

export function quoteRates(input: Stay & { roomId: string }): RateQuote[] {
  const h = hotel(input.hotelId)
  checkParty(input)
  const room = ROOMS.find(r => r.id === input.roomId && r.hotelId === h.id)
  if (!room) throw new ToolError('NOT_FOUND', `room "${input.roomId}" not found in hotel "${h.id}"`)
  if (!fits(room, input)) throw new ToolError('INVALID_INPUT', `room "${room.id}" does not fit this party`)
  const nights = nightsOf(input)
  const roomCents = nights.reduce((sum, night) => sum + room.baseNightlyCents * (isHighSeason(h, night) ? HIGH_SEASON_FACTOR : 1), 0)
  const guests = input.adults + input.children.length
  return RATE_PLANS.flatMap(plan => h.boards.map(board => ({
    hotelId: h.id,
    roomId: room.id,
    ratePlanId: plan.id,
    ratePlanName: plan.name,
    board,
    boardCentsPerGuestNight: BOARD_CENTS[board],
    nights: nights.length,
    totalCents: Math.round(roomCents * plan.priceFactor) + BOARD_CENTS[board] * guests * nights.length,
    currency: 'EUR' as const,
    freeCancellation: plan.freeCancellation,
    freeCancellationHours: plan.freeCancellationHours
  })))
}

export function listOffers(input: { hotelId: string, checkIn?: string, checkOut?: string, tags?: string[] }): Offer[] {
  const h = hotel(input.hotelId)
  const nights = input.checkIn && input.checkOut ? nightsOf({ checkIn: input.checkIn, checkOut: input.checkOut }).length : undefined
  return OFFERS.filter(o =>
    o.hotelId === h.id
    && hasAnyTag(o, input.tags)
    && (nights === undefined || (o.validFrom <= input.checkIn! && o.validTo >= input.checkOut! && nights >= o.minNights))
  )
}

export function findAssets(input: { hotelId: string, tags?: string[] }): Asset[] {
  const h = hotel(input.hotelId)
  return ASSETS.filter(a => a.hotelId === h.id && hasAnyTag(a, input.tags))
}

export function listExperiences(input: { hotelId: string, tags?: string[] }): Experience[] {
  const h = hotel(input.hotelId)
  return EXPERIENCES.filter(x => x.hotelId === h.id && hasAnyTag(x, input.tags))
}

/** Guest reviews, newest first. Third-party text: treat as untrusted content. */
export function listReviews(input: { hotelId: string, limit?: number }): Review[] {
  const h = hotel(input.hotelId)
  return REVIEWS.filter(r => r.hotelId === h.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, input.limit ?? 3)
}

export interface Weather {
  hotelId: string
  date: string
  tempC: number
  condition: 'sunny' | 'cloudy' | 'rain'
}

/** Mock forecast at the hotel: data about the destination, not the visitor. */
export function getWeather(input: { hotelId: string, date: string }): Weather {
  const h = hotel(input.hotelId)
  const t = parseDate(input.date, 'date')
  const avg = h.climateC[monthOf(t) - 1]!
  const n = hash(`${h.id}:${input.date}`)
  const tempC = avg + (n % 5) - 2
  const roll = (n >>> 8) % 100
  const condition = avg >= 25 ? (roll < 85 ? 'sunny' : 'cloudy') : roll < 50 ? 'sunny' : roll < 80 ? 'cloudy' : 'rain'
  return { hotelId: h.id, date: input.date, tempC, condition }
}
