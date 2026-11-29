// Hand-written hotel pages, one per demo persona. They show what the composer
// (T7) should produce, are the golden examples for its evals (T8), and
// can serve as per-segment default pages (T9).
//
// Each page is one A2UI v1.0 `createSurface` message. Components carry only
// layout choices and copy; every fact is a binding into `buildPageData`.
import { getPersona, type PersonaId } from '../mocks/personas'
import type { PageData } from '../../shared/hotel/page-data'
import { HOTEL_CATALOG_ID } from '../../shared/a2ui/hotel-catalog'
import { inferIntent, reasonText, type Segment } from '../personalization/intent'
import { findAssets } from '../tools'
import { buildPageData, type PageDataInput } from './page-data'

export const PAGE_SURFACE_ID = 'page'

type Component = Record<string, unknown> & { id: string, component: string }

const at = (path: string) => ({ '@path': path })
const event = (name: string, context?: Record<string, unknown>) => ({ event: { name, ...(context ? { context } : {}) } })

export interface PageCopy {
  hero: { headline: string, subhead?: string, asset: string, mood?: string, cta?: string }
  /**
   * The sections the page shows and their order (the composer's main layout
   * decision). The search bar always sits under the hero; the summary, local
   * info and trust bar go to the side panel, the rest to the main column.
   */
  sections: Array<'booking' | 'quote' | 'offers' | 'rooms' | 'experiences' | 'local' | 'reviews' | 'trust'>
  titles: Partial<Record<'offers' | 'rooms' | 'experiences' | 'reviews' | 'local', string>>
  offerPitch?: string
  roomPitch?: string
  experiencePitch?: string
  localNote?: string
}

/** Hotel, stay and "why you see this" lines from the persona's inferred intent. */
function fromPersona(id: PersonaId): PageDataInput {
  const { input } = getPersona(id)
  const intent = inferIntent(input)
  return {
    hotelId: intent.hotelId,
    locale: input.ctx.locale,
    stay: intent.stay,
    signals: intent.reasons.map(r => reasonText(r, input.ctx.locale))
  }
}

/** A hand-written stand-in for a composed page, so it carries the AI notice. */
function page(input: PageDataInput, copy: PageCopy): { messages: unknown[], data: PageData } {
  const data = buildPageData(input)
  data.personalization.ai = true
  return pageFromData(data, copy)
}

/** The page for this data and copy, with `data` as its data model. */
export function pageFromData(data: PageData, copy: PageCopy): { messages: unknown[], data: PageData } {
  const sectionIds: Record<PageCopy['sections'][number], string> = {
    booking: 'booking', quote: 'quote', offers: 'offers', rooms: 'rooms',
    experiences: 'experiences', local: 'local', reviews: 'reviews', trust: 'trust'
  }
  const ASIDE: Array<PageCopy['sections'][number]> = ['quote', 'local', 'trust']
  const main = copy.sections.filter(s => s !== 'booking' && !ASIDE.includes(s)).map(s => sectionIds[s])
  const aside = copy.sections.filter(s => ASIDE.includes(s)).map(s => sectionIds[s])
  const components: Component[] = [
    { id: 'root', component: 'Column', children: ['notice', 'hero', ...(copy.sections.includes('booking') ? ['booking'] : []), 'layout'] },
    { id: 'layout', component: 'BookingLayout', main, aside },
    { id: 'notice', component: 'PersonalizationNotice', signals: at('/personalization/signals'), optOut: event('optOutPersonalization') },
    {
      id: 'hero',
      component: 'HotelHero',
      headline: copy.hero.headline,
      ...(copy.hero.subhead ? { subhead: copy.hero.subhead } : {}),
      hotel: at('/hotel'),
      asset: at(`/assets/${copy.hero.asset}`),
      ...(copy.hero.mood ? { mood: copy.hero.mood } : {}),
      ...(copy.hero.cta ? { cta: 'hero_cta' } : {})
    },
    { id: 'booking', component: 'BookingWidget', booking: at('/booking'), action: event('searchAvailability', { booking: at('/booking') }) },
    { id: 'quote', component: 'RateSummary', quote: at('/quote'), hotel: at('/hotel'), booking: at('/booking'), action: event('startBooking', { quote: at('/quote') }) },
    { id: 'offers', component: 'OfferGrid', ...(copy.titles.offers ? { title: copy.titles.offers } : {}), children: { componentId: 'offer_card', path: '/offers' } },
    { id: 'offer_card', component: 'OfferCard', offer: at(''), ...(copy.offerPitch ? { pitch: copy.offerPitch } : {}), action: event('viewOffer', { offerId: at('id') }) },
    { id: 'rooms', component: 'RoomList', ...(copy.titles.rooms ? { title: copy.titles.rooms } : {}), children: { componentId: 'room_card', path: '/rooms' } },
    { id: 'room_card', component: 'RoomCard', room: at(''), ...(copy.roomPitch ? { pitch: copy.roomPitch } : {}), choice: at('/choice'), action: event('selectRoom', { roomId: at('id'), booking: at('/booking'), choice: at('/choice') }) },
    { id: 'experiences', component: 'ExperienceGrid', ...(copy.titles.experiences ? { title: copy.titles.experiences } : {}), children: { componentId: 'experience_card', path: '/experiences' } },
    { id: 'experience_card', component: 'ExperienceCard', experience: at(''), ...(copy.experiencePitch ? { pitch: copy.experiencePitch } : {}) },
    { id: 'local', component: 'LocalInfo', weather: at('/weather'), ...(copy.localNote ? { note: copy.localNote } : {}) },
    { id: 'reviews', component: 'ReviewHighlights', ...(copy.titles.reviews ? { title: copy.titles.reviews } : {}), reviews: at('/reviews') },
    { id: 'trust', component: 'TrustBar', badges: ['bestPrice', 'securePayment', 'directSupport'], ...(data.quote ? { freeCancellation: at('/quote/freeCancellation') } : {}) }
  ]
  if (copy.hero.cta) {
    components.push(
      { id: 'hero_cta', component: 'Button', variant: 'primary', child: 'hero_cta_label', action: event('scrollTo', { section: 'rooms' }) },
      { id: 'hero_cta_label', component: 'Text', text: copy.hero.cta }
    )
  }
  // Keep only the components the page uses (sections not listed are dropped).
  // A card stays only with its grid.
  const cards: Partial<Record<PageCopy['sections'][number], string>> = { offers: 'offer_card', rooms: 'room_card', experiences: 'experience_card' }
  const used = new Set(['root', 'layout', 'notice', 'hero', 'hero_cta', 'hero_cta_label', ...copy.sections.flatMap(s => [sectionIds[s], cards[s] ?? []].flat())])
  return {
    data,
    messages: [{
      version: '1.0',
      createSurface: {
        surfaceId: PAGE_SURFACE_ID,
        catalogId: HOTEL_CATALOG_ID,
        dataModel: data,
        components: components.filter(c => used.has(c.id))
      }
    }]
  }
}

// --- Standard page ----------------------------------------------------------
// Used when the composer has no model or the model's page fails the
// guardrails, and for visitors who opt out (T10). Fixed copy per language.

type Lang = 'en' | 'es' | 'de' | 'fr'

const STANDARD_COPY: Record<Lang, { headline: Record<Segment, string>, titles: Required<Pick<PageCopy['titles'], 'rooms' | 'offers' | 'experiences' | 'reviews'>> }> = {
  en: {
    headline: { family: 'Holidays for the whole family', couple: 'Time for two', business: 'Work and rest, close to everything', neutral: 'Your stay in {city}' },
    titles: { rooms: 'Rooms', offers: 'Offers', experiences: 'Things to do', reviews: 'Guest reviews' }
  },
  es: {
    headline: { family: 'Vacaciones para toda la familia', couple: 'Tiempo para dos', business: 'Trabajo y descanso, cerca de todo', neutral: 'Tu estancia en {city}' },
    titles: { rooms: 'Habitaciones', offers: 'Ofertas', experiences: 'Qué hacer', reviews: 'Opiniones de clientes' }
  },
  de: {
    headline: { family: 'Urlaub für die ganze Familie', couple: 'Zeit zu zweit', business: 'Arbeiten und erholen, nah an allem', neutral: 'Ihr Aufenthalt in {city}' },
    titles: { rooms: 'Zimmer', offers: 'Angebote', experiences: 'Erlebnisse', reviews: 'Gästebewertungen' }
  },
  fr: {
    headline: { family: 'Des vacances pour toute la famille', couple: 'Un moment à deux', business: 'Travailler et se reposer, près de tout', neutral: 'Votre séjour à {city}' },
    titles: { rooms: 'Chambres', offers: 'Offres', experiences: 'À faire sur place', reviews: 'Avis des clients' }
  }
}

const MOOD: Record<Segment, string> = { family: 'sunny', couple: 'cosy', business: 'calm', neutral: 'calm' }

export function standardPage(data: PageData, segment: Segment): { messages: unknown[], data: PageData } {
  const prefix = data.meta.locale.slice(0, 2)
  const copy = STANDARD_COPY[prefix === 'es' || prefix === 'de' || prefix === 'fr' ? prefix : 'en']
  const asset = findAssets({ hotelId: data.hotel.id, tags: ['hero'] })[0]?.id ?? Object.keys(data.assets)[0]
  if (!asset) throw new Error(`hotel "${data.hotel.id}" has no hero image`)
  // Sections without data are left out, as the brief asks of the model.
  const has: Record<PageCopy['sections'][number], boolean> = {
    booking: true,
    quote: Boolean(data.quote),
    rooms: data.rooms.length > 0,
    offers: data.offers.length > 0,
    experiences: data.experiences.length > 0,
    local: false,
    reviews: data.reviews.length > 0,
    trust: true
  }
  const order: PageCopy['sections'] = ['booking', 'quote', 'rooms', 'offers', 'experiences', 'reviews', 'trust']
  return pageFromData(data, {
    hero: { headline: copy.headline[segment].replace('{city}', data.hotel.city), asset, mood: MOOD[segment] },
    sections: order.filter(s => has[s]),
    titles: copy.titles
  })
}

export const PERSONA_SURFACES: Record<PersonaId, () => { messages: unknown[], data: PageData }> = {
  'family-de': () => page(fromPersona('family-de'), {
    hero: { headline: 'Ein Sommer, an den sich die Kinder erinnern', subhead: 'Kinderclub, Familiensuiten und der Pool nur ein paar Schritte vom Strand.', asset: 'mallorca_hero_pool', mood: 'sunny', cta: 'Familiensuiten ansehen' },
    sections: ['booking', 'rooms', 'offers', 'experiences', 'reviews', 'trust'],
    titles: { rooms: 'Zimmer für Ihre Familie', offers: 'Angebote für Ihren Aufenthalt', experiences: 'Für Groß und Klein', reviews: 'Das sagen Familien' },
    roomPitch: 'Platz für alle, damit auch die Eltern zur Ruhe kommen.',
    offerPitch: 'Weniger planen, mehr Urlaub mit der ganzen Familie.'
  }),
  'business-madrid': () => page(fromPersona('business-madrid'), {
    hero: { headline: 'Bienvenido de nuevo a Madrid', subhead: 'A un paseo del recinto ferial, con espacio de coworking y salida tardía.', asset: 'madrid_lobby', mood: 'calm' },
    sections: ['quote', 'booking', 'offers', 'rooms', 'local', 'trust'],
    titles: { offers: 'Para tu viaje de trabajo', rooms: 'Habitaciones' },
    offerPitch: 'Trabaja entre reuniones y sal sin prisas.',
    roomPitch: 'Escritorio amplio y una habitación tranquila.',
    localNote: 'Previsión para tu llegada.'
  }),
  'couple-fr': () => page(fromPersona('couple-fr'), {
    hero: { headline: 'Un week-end à deux face à la mer', subhead: 'Hôtel réservé aux adultes, spa et cuisine de la Costa Brava.', asset: 'costabrava_terrace', mood: 'cosy', cta: 'Voir les suites' },
    sections: ['offers', 'rooms', 'experiences', 'local', 'reviews', 'booking', 'trust'],
    titles: { offers: 'Escapades à deux', rooms: 'Chambres avec vue', experiences: 'À vivre sur place', reviews: 'Ils ont aimé' },
    offerPitch: 'Le temps de ralentir, ensemble.',
    roomPitch: 'Pensée pour deux, avec la mer en toile de fond.',
    experiencePitch: 'Un moment à partager.'
  }),
  'cold-start': () => page(fromPersona('cold-start'), {
    hero: { headline: 'Stay in the heart of Seville', subhead: 'A boutique hotel with an Andalusian patio, steps from the old town.', asset: 'sevilla_patio', mood: 'calm' },
    sections: ['booking', 'rooms', 'offers', 'experiences', 'reviews', 'trust'],
    titles: { rooms: 'Rooms', offers: 'Offers', experiences: 'Things to do', reviews: 'Guest reviews' }
  })
}
