// Mock data for the hotel network. Facts only: prices, capacity, terms and
// image URLs live here and reach the page through tools, never through the LLM.
import type { NetworkBrand } from '../../shared/hotel/brands'

export type Board = 'RO' | 'BB' | 'HB' | 'AI'

export interface Hotel {
  id: string
  name: string
  city: string
  country: string
  /** Fictional street address and phone (mock data). */
  address: string
  phone: string
  /** Local times, HH:MM. */
  checkInTime: string
  checkOutTime: string
  /** Legal entity operating the hotel (consent is per brand). */
  brand: NetworkBrand
  tags: string[]
  /** Monthly average max temperature, Jan..Dec (mock climate). */
  climateC: number[]
  /** Months (1-12) priced as high season. */
  highSeason: number[]
  boards: Board[]
}

export interface Room {
  id: string
  hotelId: string
  name: string
  maxOccupancy: number
  adultsOnly: boolean
  units: number
  baseNightlyCents: number
  tags: string[]
  sizeM2: number
  /** Amenity keys, labelled in the renderer. */
  amenities: string[]
}

export interface RatePlan {
  id: 'flex' | 'non-refundable'
  name: string
  priceFactor: number
  freeCancellation: boolean
  /** Hours before check-in until which cancellation is free. */
  freeCancellationHours?: number
}

export interface Offer {
  id: string
  hotelId: string
  name: string
  tags: string[]
  validFrom: string
  validTo: string
  minNights: number
  /** What the offer includes, as facts the composer may reference. */
  includes: string[]
  board?: Board
  discountPct?: number
}

export interface Asset {
  id: string
  hotelId: string
  url: string
  alt: string
  tags: string[]
  /** Must stay false for photos that depict real rooms (policy). */
  aiGenerated: false
  credit: string
}

export interface Experience {
  id: string
  hotelId: string
  name: string
  tags: string[]
  durationMin: number
  priceCents?: number
}

export interface Review {
  id: string
  hotelId: string
  author: string
  country: string
  rating: number
  text: string
  date: string
  source: string
}

export const HOTELS: Hotel[] = [
  {
    id: 'uai-mallorca-family',
    name: 'UAI Alcúdia Family Resort',
    city: 'Alcúdia',
    country: 'ES',
    address: 'Avinguda de la Platja 12, 07400 Alcúdia, Illes Balears',
    phone: '+34 971 000 101',
    checkInTime: '15:00',
    checkOutTime: '11:00',
    brand: 'UAI Resorts S.L.',
    tags: ['family', 'beach', 'resort', 'pool'],
    climateC: [15, 15, 17, 20, 24, 28, 31, 31, 28, 24, 19, 16],
    highSeason: [6, 7, 8],
    boards: ['RO', 'BB', 'HB', 'AI']
  },
  {
    id: 'uai-madrid-ifema',
    name: 'UAI Madrid Campo de las Naciones',
    city: 'Madrid',
    country: 'ES',
    address: 'Avenida del Campo de las Naciones 3, 28042 Madrid',
    phone: '+34 910 000 202',
    checkInTime: '14:00',
    checkOutTime: '12:00',
    brand: 'UAI Urban Hotels S.A.',
    tags: ['business', 'city', 'convention', 'coworking'],
    climateC: [10, 12, 16, 18, 22, 28, 32, 31, 27, 20, 14, 10],
    highSeason: [5, 6, 9, 10],
    boards: ['RO', 'BB']
  },
  {
    id: 'uai-costabrava-spa',
    name: 'UAI Begur Adults-Only Spa',
    city: 'Begur',
    country: 'ES',
    address: 'Carrer del Far 7, 17255 Begur, Girona',
    phone: '+34 972 000 303',
    checkInTime: '15:00',
    checkOutTime: '12:00',
    brand: 'UAI Resorts S.L.',
    tags: ['couple', 'adults-only', 'spa', 'gastronomy', 'beach'],
    climateC: [13, 14, 16, 18, 21, 25, 28, 28, 25, 21, 17, 14],
    highSeason: [6, 7, 8, 9],
    boards: ['RO', 'BB', 'HB']
  },
  {
    id: 'uai-sevilla-centro',
    name: 'UAI Sevilla Santa Cruz',
    city: 'Sevilla',
    country: 'ES',
    address: 'Calle de los Naranjos 21, 41004 Sevilla',
    phone: '+34 954 000 404',
    checkInTime: '14:00',
    checkOutTime: '11:00',
    brand: 'UAI Urban Hotels S.A.',
    tags: ['city', 'culture', 'boutique'],
    climateC: [16, 18, 22, 24, 28, 33, 36, 36, 32, 26, 20, 17],
    highSeason: [3, 4, 5, 10],
    boards: ['RO', 'BB']
  }
]

export const ROOMS: Room[] = [
  { id: 'mallorca-double-garden', hotelId: 'uai-mallorca-family', name: 'Garden Double', maxOccupancy: 3, adultsOnly: false, units: 40, baseNightlyCents: 14_000, tags: ['garden'], sizeM2: 26, amenities: ['air-conditioning', 'wifi', 'terrace', 'safe', 'minibar', 'hairdryer'] },
  { id: 'mallorca-family-suite', hotelId: 'uai-mallorca-family', name: 'Family Suite', maxOccupancy: 5, adultsOnly: false, units: 18, baseNightlyCents: 24_000, tags: ['family', 'two-bedrooms'], sizeM2: 48, amenities: ['air-conditioning', 'wifi', 'two-bathrooms', 'kitchenette', 'cots', 'balcony', 'safe', 'smart-tv'] },
  { id: 'mallorca-swimup-family', hotelId: 'uai-mallorca-family', name: 'Swim-up Family Room', maxOccupancy: 4, adultsOnly: false, units: 6, baseNightlyCents: 29_000, tags: ['family', 'pool'], sizeM2: 38, amenities: ['pool-access', 'air-conditioning', 'wifi', 'terrace', 'cots', 'safe', 'smart-tv'] },
  { id: 'madrid-standard', hotelId: 'uai-madrid-ifema', name: 'Standard King', maxOccupancy: 2, adultsOnly: false, units: 120, baseNightlyCents: 11_000, tags: ['desk'], sizeM2: 22, amenities: ['desk', 'wifi', 'air-conditioning', 'coffee-machine', 'soundproofing', 'safe'] },
  { id: 'madrid-executive', hotelId: 'uai-madrid-ifema', name: 'Executive Room', maxOccupancy: 2, adultsOnly: false, units: 30, baseNightlyCents: 16_000, tags: ['desk', 'lounge-access', 'business'], sizeM2: 30, amenities: ['lounge-access', 'desk', 'wifi', 'air-conditioning', 'coffee-machine', 'soundproofing', 'bathrobe', 'safe'] },
  { id: 'costabrava-sea-view', hotelId: 'uai-costabrava-spa', name: 'Sea View Double', maxOccupancy: 2, adultsOnly: true, units: 24, baseNightlyCents: 21_000, tags: ['sea-view', 'romantic'], sizeM2: 28, amenities: ['sea-view', 'balcony', 'air-conditioning', 'wifi', 'bathrobe', 'coffee-machine'] },
  { id: 'costabrava-spa-suite', hotelId: 'uai-costabrava-spa', name: 'Spa Suite with Private Terrace', maxOccupancy: 2, adultsOnly: true, units: 6, baseNightlyCents: 34_000, tags: ['spa', 'terrace', 'romantic'], sizeM2: 45, amenities: ['private-terrace', 'hot-tub', 'sea-view', 'air-conditioning', 'wifi', 'bathrobe', 'coffee-machine', 'minibar'] },
  { id: 'sevilla-patio', hotelId: 'uai-sevilla-centro', name: 'Patio Double', maxOccupancy: 2, adultsOnly: false, units: 20, baseNightlyCents: 13_000, tags: ['patio'], sizeM2: 20, amenities: ['patio-view', 'air-conditioning', 'wifi', 'soundproofing', 'safe', 'hairdryer'] },
  { id: 'sevilla-junior-suite', hotelId: 'uai-sevilla-centro', name: 'Junior Suite', maxOccupancy: 3, adultsOnly: false, units: 8, baseNightlyCents: 19_000, tags: ['rooftop-view'], sizeM2: 34, amenities: ['rooftop-view', 'air-conditioning', 'wifi', 'sofa-bed', 'coffee-machine', 'bathrobe', 'safe'] }
]

/** Nights a room is closed for sale (sold out), `from` inclusive, `to` exclusive. */
export const STOP_SALES: Array<{ roomId: string, from: string, to: string }> = [
  // Seville April Fair: the junior suites are fully booked.
  { roomId: 'sevilla-junior-suite', from: '2027-04-20', to: '2027-04-26' }
]

export const RATE_PLANS: RatePlan[] = [
  { id: 'flex', name: 'Flexible', priceFactor: 1, freeCancellation: true, freeCancellationHours: 48 },
  { id: 'non-refundable', name: 'Non-refundable', priceFactor: 0.9, freeCancellation: false }
]

/** Board supplement per guest and night. */
export const BOARD_CENTS: Record<Board, number> = { RO: 0, BB: 1_800, HB: 4_200, AI: 7_500 }

/** High-season price multiplier. */
export const HIGH_SEASON_FACTOR = 1.35

export const OFFERS: Offer[] = [
  { id: 'mallorca-half-board-family', hotelId: 'uai-mallorca-family', name: 'Family Half Board', tags: ['family', 'board'], validFrom: '2027-05-01', validTo: '2027-10-31', minNights: 5, includes: ['half-board', 'kids-club'], board: 'HB', discountPct: 10 },
  { id: 'mallorca-kids-stay-free', hotelId: 'uai-mallorca-family', name: 'Kids Stay Free', tags: ['family', 'kids'], validFrom: '2027-09-01', validTo: '2027-10-31', minNights: 3, includes: ['kids-free-under-12'] },
  { id: 'madrid-work-and-stay', hotelId: 'uai-madrid-ifema', name: 'Work & Stay', tags: ['business', 'coworking'], validFrom: '2027-01-01', validTo: '2027-12-31', minNights: 1, includes: ['coworking-pass', 'late-checkout-14h', 'breakfast'], board: 'BB' },
  { id: 'costabrava-spa-escape', hotelId: 'uai-costabrava-spa', name: 'Spa Escape for Two', tags: ['couple', 'spa'], validFrom: '2027-03-01', validTo: '2027-11-30', minNights: 2, includes: ['spa-circuit', 'couples-massage', 'breakfast'], board: 'BB' },
  { id: 'costabrava-gastro-weekend', hotelId: 'uai-costabrava-spa', name: 'Gastronomy Weekend', tags: ['couple', 'gastronomy'], validFrom: '2027-03-01', validTo: '2027-11-30', minNights: 2, includes: ['tasting-menu', 'wine-pairing'] },
  { id: 'sevilla-culture-pass', hotelId: 'uai-sevilla-centro', name: 'Culture Pass', tags: ['culture', 'city'], validFrom: '2027-01-01', validTo: '2027-12-31', minNights: 2, includes: ['alcazar-tickets', 'breakfast'], board: 'BB' }
]

// Placeholder images until real, licensed hotel photography is added.
// They depict nothing real, so `aiGenerated: false` is honest for them too.
/**
 * A stock photo from Pexels (free for commercial use under the Pexels
 * license; credit kept as good practice). These are illustrative photos for
 * the fictional demo hotels, not photos of the hotels: in production each
 * hotel supplies its own photos.
 */
function pexels(id: number, photographer: string): Pick<Asset, 'url' | 'credit' | 'aiGenerated'> {
  return {
    url: `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`,
    credit: `Photo by ${photographer} on Pexels (https://www.pexels.com/photo/${id}/)`,
    aiGenerated: false
  }
}

// Asset ids are snake_case: the model binds `/assets/<id>`, and A2UI Express
// paths cannot contain hyphens. Room photos are tagged with their room id.
export const ASSETS: Asset[] = [
  { id: 'mallorca_hero_pool', hotelId: 'uai-mallorca-family', ...pexels(24405882, 'Jack Atkinson'), alt: 'Resort pool with palm trees and loungers under a clear sky', tags: ['hero', 'pool', 'family'] },
  { id: 'mallorca_beach', hotelId: 'uai-mallorca-family', ...pexels(33018801, 'Miquel Rosselló Calafell'), alt: 'Sandy beach with clear water and gentle waves', tags: ['hero', 'beach'] },
  { id: 'mallorca_pool_garden', hotelId: 'uai-mallorca-family', ...pexels(14442396, 'LADY LUCK'), alt: 'Resort pool and spa terrace surrounded by greenery', tags: ['pool', 'family'] },
  { id: 'mallorca_garden_double', hotelId: 'uai-mallorca-family', ...pexels(34769651, 'Moussa Idrissi'), alt: 'Room with two beds and a balcony', tags: ['room', 'mallorca-double-garden'] },
  { id: 'mallorca_family_suite', hotelId: 'uai-mallorca-family', ...pexels(37510903, 'hugoteconecta'), alt: 'Bright bedroom with patio access and a sea view', tags: ['room', 'mallorca-family-suite'] },
  { id: 'mallorca_swimup_room', hotelId: 'uai-mallorca-family', ...pexels(29702284, 'Ahmet ÇÖTÜR'), alt: 'Room with a balcony and a view of the coast', tags: ['room', 'mallorca-swimup-family'] },
  { id: 'madrid_lobby', hotelId: 'uai-madrid-ifema', ...pexels(17109108, 'Matheus Bertelli'), alt: 'Hotel lobby with poufs, tables and plants', tags: ['hero', 'business', 'coworking'] },
  { id: 'madrid_standard_king', hotelId: 'uai-madrid-ifema', ...pexels(4887696, 'Neron Photos'), alt: 'Room with a white bed and a brick wall', tags: ['room', 'madrid-standard'] },
  { id: 'madrid_executive_room', hotelId: 'uai-madrid-ifema', ...pexels(37526148, 'phát hồ'), alt: 'Room with a king-size bed and a seating area', tags: ['room', 'business', 'madrid-executive'] },
  { id: 'costabrava_terrace', hotelId: 'uai-costabrava-spa', ...pexels(19045886, 'Luca Luperto'), alt: 'Balcony overlooking a beach and a calm blue sea', tags: ['hero', 'romantic', 'couple'] },
  { id: 'costabrava_sea_view', hotelId: 'uai-costabrava-spa', ...pexels(27195986, 'Ahmet ÇÖTÜR'), alt: 'Bedroom with a large bed and a balcony overlooking the sea', tags: ['room', 'costabrava-sea-view'] },
  { id: 'costabrava_spa_suite', hotelId: 'uai-costabrava-spa', ...pexels(19799232, 'Andrew Neel'), alt: 'Bedroom opening onto a terrace with a sea view at sunset', tags: ['room', 'costabrava-spa-suite'] },
  { id: 'costabrava_spa', hotelId: 'uai-costabrava-spa', ...pexels(6667423, 'Pavel Danilyuk'), alt: 'Indoor spa pool with stone walls', tags: ['spa', 'couple'] },
  { id: 'costabrava_restaurant', hotelId: 'uai-costabrava-spa', ...pexels(265884, 'Pixabay'), alt: 'Dining room with tables set for dinner', tags: ['gastronomy'] },
  { id: 'sevilla_patio', hotelId: 'uai-sevilla-centro', ...pexels(22695684, 'Javier Balseiro'), alt: 'Andalusian patio with traditional tiles', tags: ['hero', 'culture'] },
  { id: 'sevilla_patio_double', hotelId: 'uai-sevilla-centro', ...pexels(11724579, 'Nikolina'), alt: 'Room with a wooden bed and a painting above it', tags: ['room', 'sevilla-patio'] },
  { id: 'sevilla_junior_suite', hotelId: 'uai-sevilla-centro', ...pexels(37855580, 'Cihad YILDIZ'), alt: 'Room with a bedside lamp and warm decor', tags: ['room', 'sevilla-junior-suite'] }
]

// Mock guest reviews. In production these are real reviews from a review
// provider; the composer may select them but never writes or edits them.
export const REVIEWS: Review[] = [
  { id: 'rv-m1', hotelId: 'uai-mallorca-family', author: 'Katrin', country: 'DE', rating: 5, text: 'The kids club was the highlight for our two. Clean family suite, great pool.', date: '2026-08-21', source: 'verified stay' },
  { id: 'rv-m2', hotelId: 'uai-mallorca-family', author: 'Tom', country: 'GB', rating: 4, text: 'Beach right in front and shallow water. Dinner buffet can get busy.', date: '2026-07-30', source: 'verified stay' },
  { id: 'rv-d1', hotelId: 'uai-madrid-ifema', author: 'Laura', country: 'ES', rating: 5, text: 'Five minutes on foot to the convention centre. Quiet rooms and a proper desk.', date: '2026-10-12', source: 'verified stay' },
  { id: 'rv-d2', hotelId: 'uai-madrid-ifema', author: 'Marc', country: 'FR', rating: 4, text: 'Coworking space was handy between meetings. Breakfast starts early.', date: '2026-09-03', source: 'verified stay' },
  { id: 'rv-c1', hotelId: 'uai-costabrava-spa', author: 'Camille', country: 'FR', rating: 5, text: 'Calm, adults only, and the tasting menu was superb. The terrace at sunset!', date: '2026-06-15', source: 'verified stay' },
  { id: 'rv-c2', hotelId: 'uai-costabrava-spa', author: 'Jordi', country: 'ES', rating: 5, text: 'Spa circuit and massage were excellent. Small hotel, very personal service.', date: '2026-09-22', source: 'verified stay' },
  { id: 'rv-s1', hotelId: 'uai-sevilla-centro', author: 'Anna', country: 'IT', rating: 5, text: 'Beautiful patio and walking distance to everything in the old town.', date: '2026-04-11', source: 'verified stay' }
]

export const EXPERIENCES: Experience[] = [
  { id: 'mallorca-kids-club', hotelId: 'uai-mallorca-family', name: 'Kids Club (4–12)', tags: ['family', 'kids'], durationMin: 240 },
  { id: 'mallorca-snorkel', hotelId: 'uai-mallorca-family', name: 'Family snorkel trip', tags: ['family', 'sea', 'outdoor'], durationMin: 180, priceCents: 3_500 },
  { id: 'madrid-coworking', hotelId: 'uai-madrid-ifema', name: 'Coworking day pass', tags: ['business', 'coworking'], durationMin: 600, priceCents: 2_000 },
  { id: 'madrid-gym-early', hotelId: 'uai-madrid-ifema', name: 'Gym from 6:00', tags: ['business', 'wellness'], durationMin: 60 },
  { id: 'costabrava-tasting-menu', hotelId: 'uai-costabrava-spa', name: 'Seven-course tasting menu', tags: ['gastronomy', 'couple'], durationMin: 150, priceCents: 9_500 },
  { id: 'costabrava-couples-massage', hotelId: 'uai-costabrava-spa', name: 'Couples massage', tags: ['spa', 'couple'], durationMin: 60, priceCents: 14_000 },
  { id: 'costabrava-kayak', hotelId: 'uai-costabrava-spa', name: 'Sunset kayak to the coves', tags: ['outdoor', 'sea', 'couple'], durationMin: 120, priceCents: 4_500 },
  { id: 'sevilla-flamenco', hotelId: 'uai-sevilla-centro', name: 'Flamenco night', tags: ['culture'], durationMin: 90, priceCents: 3_000 }
]
