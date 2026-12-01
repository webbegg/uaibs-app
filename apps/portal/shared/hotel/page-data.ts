// The data model of a hotel page surface. Built on the server from tool
// results only (server/a2ui/page-data.ts); hotel-catalog components bind to
// these shapes. Nothing here is written by the LLM.

export interface Money {
  amountCents: number
}

export interface AssetView {
  url: string
  alt: string
}

export interface OfferView {
  id: string
  name: string
  includes: string[]
  validTo: string
  minNights: number
  board?: string
}

/** One bookable rate of a room for the searched stay (all taxes included). */
export interface RateView {
  ratePlanId: string
  ratePlanName: string
  board: string
  nights: number
  totalCents: number
  freeCancellation: boolean
  freeCancellationHours?: number
}

export interface RoomView {
  id: string
  name: string
  maxOccupancy: number
  adultsOnly: boolean
  tags: string[]
  sizeM2: number
  amenities: string[]
  photos: AssetView[]
  /** Cheapest total for the searched stay; absent without a stay. */
  fromTotal?: Money & { nights: number }
  /** Free units over the stay; absent without a stay. */
  unitsLeft?: number
  /** Every rate for the stay; absent without a stay. */
  rates?: RateView[]
}

/** The rate the visitor picked on a room card; written by the card, read by `selectRoom`. */
export interface ChoiceView {
  ratePlanId?: string
  board?: string
}

export interface ExperienceView {
  id: string
  name: string
  durationMin: number
  price?: Money
  tags: string[]
}

export interface ReviewView {
  id: string
  author: string
  country: string
  rating: number
  text: string
  date: string
  /** Where the review was collected; reviews are real guest text, never generated. */
  source: string
}

export interface WeatherView {
  city: string
  date: string
  tempC: number
  condition: 'sunny' | 'cloudy' | 'rain'
}

export interface QuoteView {
  roomId: string
  roomName: string
  ratePlanId: string
  ratePlanName: string
  board: string
  nights: number
  totalCents: number
  freeCancellation: boolean
  freeCancellationHours?: number
  /** The stay this quote was priced for (the search bar may since have changed). */
  stay: BookingView
}

export interface BookingView {
  checkIn: string
  checkOut: string
  adults: number
  children: number[]
}

export interface PageData {
  meta: { locale: string, currency: 'EUR' }
  hotel: { id: string, name: string, city: string, address: string, phone: string, checkInTime: string, checkOutTime: string }
  assets: Record<string, AssetView>
  booking: BookingView
  offers: OfferView[]
  rooms: RoomView[]
  experiences: ExperienceView[]
  reviews: ReviewView[]
  weather?: WeatherView
  quote?: QuoteView
  choice: ChoiceView
  /** The signals used to personalise, listed in the notice (deterministic, T6). */
  /**
   * `signals`: why the visitor sees this page. `ai`: the model composed it;
   * set by the server only, so the model can't hide the AI notice.
   */
  personalization: { signals: string[], ai: boolean }
}
