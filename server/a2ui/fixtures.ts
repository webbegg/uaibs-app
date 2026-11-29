// Hand-written hotel pages, one per demo persona. They show what the composer
// (T7) should produce, are the golden examples for its evals (T8), and
// can serve as per-segment default pages (T9).
//
// Each page is one A2UI v1.0 `createSurface` message. Components carry only
// layout choices and copy; every fact is a binding into `buildPageData`.
import type { PersonaId } from '../mocks/personas'
import type { PageData } from '../../shared/hotel/page-data'
import { HOTEL_CATALOG_ID } from '../../shared/a2ui/hotel-catalog'
import { buildPageData, type PageDataInput } from './page-data'

export const PAGE_SURFACE_ID = 'page'

type Component = Record<string, unknown> & { id: string, component: string }

const at = (path: string) => ({ '@path': path })
const event = (name: string, context?: Record<string, unknown>) => ({ event: { name, ...(context ? { context } : {}) } })

interface PageCopy {
  hero: { headline: string, subhead?: string, asset: string, mood?: string, cta?: string }
  /** Section order below the hero (the composer's main layout decision). */
  sections: Array<'booking' | 'quote' | 'offers' | 'rooms' | 'experiences' | 'local' | 'reviews' | 'trust'>
  titles: Partial<Record<'offers' | 'rooms' | 'experiences' | 'reviews' | 'local', string>>
  offerPitch?: string
  roomPitch?: string
  experiencePitch?: string
  localNote?: string
}

function page(input: PageDataInput, copy: PageCopy): { messages: unknown[], data: PageData } {
  const data = buildPageData(input)
  const sectionIds: Record<PageCopy['sections'][number], string> = {
    booking: 'booking', quote: 'quote', offers: 'offers', rooms: 'rooms',
    experiences: 'experiences', local: 'local', reviews: 'reviews', trust: 'trust'
  }
  const components: Component[] = [
    { id: 'root', component: 'Column', children: ['notice', 'hero', ...copy.sections.map(s => sectionIds[s])] },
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
    { id: 'quote', component: 'RateSummary', quote: at('/quote'), action: event('startBooking', { quote: at('/quote') }) },
    { id: 'offers', component: 'OfferGrid', ...(copy.titles.offers ? { title: copy.titles.offers } : {}), children: { componentId: 'offer_card', path: '/offers' } },
    { id: 'offer_card', component: 'OfferCard', offer: at('.'), ...(copy.offerPitch ? { pitch: copy.offerPitch } : {}), action: event('viewOffer', { offerId: at('id') }) },
    { id: 'rooms', component: 'RoomList', ...(copy.titles.rooms ? { title: copy.titles.rooms } : {}), children: { componentId: 'room_card', path: '/rooms' } },
    { id: 'room_card', component: 'RoomCard', room: at('.'), ...(copy.roomPitch ? { pitch: copy.roomPitch } : {}), action: event('selectRoom', { roomId: at('id') }) },
    { id: 'experiences', component: 'ExperienceGrid', ...(copy.titles.experiences ? { title: copy.titles.experiences } : {}), children: { componentId: 'experience_card', path: '/experiences' } },
    { id: 'experience_card', component: 'ExperienceCard', experience: at('.'), ...(copy.experiencePitch ? { pitch: copy.experiencePitch } : {}) },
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
  const used = new Set(['root', 'notice', 'hero', 'hero_cta', 'hero_cta_label', 'offer_card', 'room_card', 'experience_card', ...copy.sections.map(s => sectionIds[s])])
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

export const PERSONA_SURFACES: Record<PersonaId, () => { messages: unknown[], data: PageData }> = {
  'family-de': () => page({
    hotelId: 'uai-mallorca-family',
    locale: 'de-DE',
    stay: { checkIn: '2027-08-02', checkOut: '2027-08-09', adults: 2, children: [5, 9] },
    signals: ['Ihre Suche: 2 Erwachsene, 2 Kinder, 7 Nächte im August', 'Sie kamen über eine Anzeige für Familienresorts']
  }, {
    hero: { headline: 'Ein Sommer, an den sich die Kinder erinnern', subhead: 'Kinderclub, Familiensuiten und der Pool nur ein paar Schritte vom Strand.', asset: 'mallorca-hero-pool', mood: 'sunny', cta: 'Familiensuiten ansehen' },
    sections: ['booking', 'rooms', 'offers', 'experiences', 'reviews', 'trust'],
    titles: { rooms: 'Zimmer für Ihre Familie', offers: 'Angebote für Ihren Aufenthalt', experiences: 'Für Groß und Klein', reviews: 'Das sagen Familien' },
    roomPitch: 'Platz für alle, damit auch die Eltern zur Ruhe kommen.',
    offerPitch: 'Weniger planen, mehr Urlaub mit der ganzen Familie.'
  }),
  'business-madrid': () => page({
    hotelId: 'uai-madrid-ifema',
    locale: 'es-ES',
    stay: { checkIn: '2027-03-23', checkOut: '2027-03-25', adults: 1, children: [] },
    signals: ['Tus estancias anteriores en hoteles de ciudad de la red (con tu consentimiento)', 'Viajes entre semana de 1–2 noches']
  }, {
    hero: { headline: 'Bienvenido de nuevo a Madrid', subhead: 'A un paseo del recinto ferial, con espacio de coworking y salida tardía.', asset: 'madrid-lobby', mood: 'calm' },
    sections: ['quote', 'booking', 'offers', 'rooms', 'local', 'trust'],
    titles: { offers: 'Para tu viaje de trabajo', rooms: 'Habitaciones' },
    offerPitch: 'Trabaja entre reuniones y sal sin prisas.',
    roomPitch: 'Escritorio amplio y una habitación tranquila.',
    localNote: 'Previsión para tu llegada.'
  }),
  'couple-fr': () => page({
    hotelId: 'uai-costabrava-spa',
    locale: 'fr-FR',
    stay: { checkIn: '2027-06-04', checkOut: '2027-06-06', adults: 2, children: [] },
    signals: ['Vous avez consulté la suite spa et le menu dégustation', 'Prévisions ensoleillées à destination']
  }, {
    hero: { headline: 'Un week-end à deux face à la mer', subhead: 'Hôtel réservé aux adultes, spa et cuisine de la Costa Brava.', asset: 'costabrava-terrace', mood: 'cosy', cta: 'Voir les suites' },
    sections: ['offers', 'rooms', 'experiences', 'local', 'reviews', 'booking', 'trust'],
    titles: { offers: 'Escapades à deux', rooms: 'Chambres avec vue', experiences: 'À vivre sur place', reviews: 'Ils ont aimé' },
    offerPitch: 'Le temps de ralentir, ensemble.',
    roomPitch: 'Pensée pour deux, avec la mer en toile de fond.',
    experiencePitch: 'Un moment à partager.'
  }),
  'cold-start': () => page({
    hotelId: 'uai-sevilla-centro',
    locale: 'en-GB',
    signals: ['No personal data: this is our standard page, ranked by season and popularity']
  }, {
    hero: { headline: 'Stay in the heart of Seville', subhead: 'A boutique hotel with an Andalusian patio, steps from the old town.', asset: 'sevilla-patio', mood: 'calm' },
    sections: ['booking', 'rooms', 'offers', 'experiences', 'reviews', 'trust'],
    titles: { rooms: 'Rooms', offers: 'Offers', experiences: 'Things to do', reviews: 'Guest reviews' }
  })
}
