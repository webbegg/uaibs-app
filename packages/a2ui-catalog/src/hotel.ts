// Hotel catalog API (research §4): component names and prop schemas only, no
// rendering. Shared by every renderer (the portal's Vue one in
// apps/portal/app/a2ui/catalog/hotel) and the server composer, which sends
// `hotelCatalogApi.toJson()` to the model.
//
// Truth boundary, enforced by the schemas:
// - facts (prices, rooms, offers, images, reviews, weather, terms) are only
//   accepted as data bindings (`{ "path": ... }`) into server-built data;
// - copy the LLM writes is a plain string with a length cap;
// - choices are enums.
// Zod 3 on purpose: web_core reads Zod 3 internals (see ./zod.ts).
import { Catalog, type ComponentApi } from '@a2ui/web_core'
import { BASIC_COMPONENTS, BASIC_FUNCTIONS } from '@a2ui/web_core/catalogs/basic/v1'
import { ActionSchema, ChildListSchema, ChildSchema, DataBindingSchema } from '@a2ui/web_core/v1_0'
import { z } from './zod'

export const HOTEL_CATALOG_ID = 'https://uaibs.dev/a2ui/catalogs/hotel/v1/catalog.json'

/** A prop that only accepts a data binding: the value comes from server data. */
function bound(description: string) {
  return DataBindingSchema.describe(`REF:#/$defs/DataBinding|${description}`)
}

/** LLM-written copy with a hard length cap. */
function copy(maxLength: number, description: string) {
  return z.string().min(1).max(maxLength).describe(description)
}

function action(description: string) {
  return ActionSchema.describe(`REF:#/$defs/Action|${description}`)
}

function child(description: string) {
  return ChildSchema.describe(`REF:#/$defs/Child|${description}`)
}

function children(description: string) {
  return ChildListSchema.describe(`REF:#/$defs/ChildList|${description}`)
}

const sectionTitle = copy(60, 'Short section heading, in the visitor language.').optional()

export const HotelHeroApi = {
  name: 'HotelHero',
  schema: z.object({
    headline: copy(80, 'Main headline, in the visitor language. No prices, numbers or urgency.'),
    subhead: copy(160, 'One supporting sentence. No prices, numbers or urgency.').optional(),
    hotel: bound('The hotel (name and city shown above the headline): bind to `/hotel`.'),
    asset: bound('Hero image: bind to `/assets/<assetId>`, using an asset id from the data model.'),
    mood: z.enum(['sunny', 'calm', 'cosy', 'lively']).optional().describe('Visual tone of the hero overlay.'),
    cta: child('Optional call-to-action, usually a Button.').optional()
  }).strict()
} satisfies ComponentApi

export const BookingWidgetApi = {
  name: 'BookingWidget',
  schema: z.object({
    booking: bound('Two-way binding to the stay being searched: bind to `/booking`.'),
    action: action('Search action, e.g. event `searchAvailability` with context `{ "booking": { "path": "/booking" } }`.')
  }).strict()
} satisfies ComponentApi

export const OfferCardApi = {
  name: 'OfferCard',
  schema: z.object({
    offer: bound('The offer: inside an OfferGrid template bind to the item itself (`$`).'),
    pitch: copy(140, 'Why this offer suits the visitor, in their language. No prices or numbers.').optional(),
    action: action('Optional, e.g. event `viewOffer` with the offer id in its context.').optional()
  }).strict()
} satisfies ComponentApi

export const RoomCardApi = {
  name: 'RoomCard',
  schema: z.object({
    room: bound('The room: inside a RoomList template bind to the item itself (`$`).'),
    pitch: copy(140, 'Why this room suits the visitor, in their language. No prices or numbers.').optional(),
    choice: bound('The rate the visitor picks on the card (two-way): bind to `/choice`.').optional(),
    action: action('Event `selectRoom`, fired by the Book button of each rate, with context `{ "roomId": { "path": "id" }, "booking": { "path": "/booking" }, "choice": { "path": "/choice" } }`.').optional()
  }).strict()
} satisfies ComponentApi

export const ExperienceCardApi = {
  name: 'ExperienceCard',
  schema: z.object({
    experience: bound('The experience: inside an ExperienceGrid template bind to the item itself (`$`).'),
    pitch: copy(140, 'One line on why it suits the visitor. No prices or numbers.').optional()
  }).strict()
} satisfies ComponentApi

export const OfferGridApi = {
  name: 'OfferGrid',
  schema: z.object({
    title: sectionTitle,
    children: children('OfferCards, usually a template over `/offers`.')
  }).strict()
} satisfies ComponentApi

export const RoomListApi = {
  name: 'RoomList',
  schema: z.object({
    title: sectionTitle,
    children: children('RoomCards, usually a template over `/rooms`.')
  }).strict()
} satisfies ComponentApi

export const ExperienceGridApi = {
  name: 'ExperienceGrid',
  schema: z.object({
    title: sectionTitle,
    children: children('ExperienceCards, usually a template over `/experiences`.')
  }).strict()
} satisfies ComponentApi

export const ReviewHighlightsApi = {
  name: 'ReviewHighlights',
  schema: z.object({
    title: sectionTitle,
    reviews: bound('Real guest reviews: bind to `/reviews`. Never write review text.')
  }).strict()
} satisfies ComponentApi

export const TrustBarApi = {
  name: 'TrustBar',
  schema: z.object({
    badges: z.array(z.enum(['bestPrice', 'securePayment', 'directSupport'])).max(3)
      .describe('Badges that are always true for direct bookings.'),
    freeCancellation: bound('Shows the free-cancellation badge only when true: bind to `/quote/freeCancellation`.').optional()
  }).strict()
} satisfies ComponentApi

export const LocalInfoApi = {
  name: 'LocalInfo',
  schema: z.object({
    title: sectionTitle,
    weather: bound('Forecast at the hotel: bind to `/weather`.'),
    note: copy(160, 'One line about the destination, in the visitor language. No numbers.').optional()
  }).strict()
} satisfies ComponentApi

export const PersonalizationNoticeApi = {
  name: 'PersonalizationNotice',
  schema: z.object({
    signals: bound('Why the visitor sees this page. Bind to `/personalization/signals`.'),
    optOut: action('Event `optOutPersonalization`: shows the standard page.').optional()
  }).strict()
} satisfies ComponentApi

export const BookingLayoutApi = {
  name: 'BookingLayout',
  schema: z.object({
    main: children('The main column: RoomList, OfferGrid, ExperienceGrid and ReviewHighlights, in the order you choose.'),
    aside: children('The side panel, sticky on wide screens: RateSummary (always: it shows how to choose a room until one is chosen), LocalInfo, TrustBar.')
  }).strict()
} satisfies ComponentApi

export const RateSummaryApi = {
  name: 'RateSummary',
  schema: z.object({
    quote: bound('The quote to show, all taxes included: bind to `/quote`.'),
    hotel: bound('Hotel facts (check-in/out times, address, phone): bind to `/hotel`.').optional(),
    booking: bound('The stay (dates and guests): bind to `/booking`.').optional(),
    action: action('Event `startBooking` with the quote in its context. Needs a user click.').optional()
  }).strict()
} satisfies ComponentApi

export const HOTEL_COMPONENT_APIS = [
  HotelHeroApi,
  BookingWidgetApi,
  OfferCardApi,
  RoomCardApi,
  ExperienceCardApi,
  OfferGridApi,
  RoomListApi,
  ExperienceGridApi,
  ReviewHighlightsApi,
  TrustBarApi,
  LocalInfoApi,
  PersonalizationNoticeApi,
  RateSummaryApi,
  BookingLayoutApi
] as const

/**
 * Names of the basic components the hotel catalog also offers. Image only
 * with an asset's url and alt text from data (guardrails); no Video or Modal.
 */
export const HOTEL_BASIC_COMPONENTS = ['Text', 'Row', 'Column', 'List', 'Card', 'Button', 'Icon', 'Divider', 'TextField', 'Image', 'Tabs'] as const

const HOTEL_BASIC_APIS = BASIC_COMPONENTS.filter(c => (HOTEL_BASIC_COMPONENTS as readonly string[]).includes(c.name))

/** API-only catalog (no renderers), for the server: validation and `toJson()`. */
export const hotelCatalogApi = new Catalog(
  HOTEL_CATALOG_ID,
  '1.0',
  [...HOTEL_BASIC_APIS, ...HOTEL_COMPONENT_APIS],
  BASIC_FUNCTIONS
)

/**
 * What the composer may use: the hotel catalog without PersonalizationNotice,
 * which pages do not show for now (product decision, 2026-11-30). The model
 * is not told about it, and the parser rejects it.
 */
export const composerCatalogApi = new Catalog(
  HOTEL_CATALOG_ID,
  '1.0',
  [...HOTEL_BASIC_APIS, ...HOTEL_COMPONENT_APIS.filter(c => c !== PersonalizationNoticeApi)],
  BASIC_FUNCTIONS
)
