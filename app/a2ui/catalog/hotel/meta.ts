import { inject } from 'vue'
import { A2uiSurfaceKey } from '../../surface/context'

// Fixed UI text of the hotel components ("chrome"). Copy written by the LLM
// arrives already in the visitor language; this covers labels and units.
const MESSAGES = {
  en: {
    checkIn: 'Check-in', checkOut: 'Check-out', adults: 'Adults', children: 'Children', childAge: 'Age of child {n}', search: 'Search',
    validUntil: 'Valid until {date}', minNights: 'Min. {n} nights', upTo: 'Up to {n} guests', adultsOnly: 'Adults only',
    fromTotal: '{price} for {n} nights', totalIncl: 'Total for {n} nights, taxes included', freeCancel: 'Free cancellation up to {h} h before arrival',
    nonRefundable: 'Non-refundable', continue: 'Continue to booking', aiNotice: 'This page was put together with AI',
    whyYouSee: 'Why you see this', optOut: 'Show the standard page', reviews: 'What guests say', minutes: '{n} min',
    bestPrice: 'Best price when you book direct', securePayment: 'Secure payment', directSupport: 'Help from the hotel team', freeCancellation: 'Free cancellation',
    sunny: 'Sunny', cloudy: 'Cloudy', rain: 'Rain', weatherIn: 'Weather in {city}'
  },
  es: {
    checkIn: 'Entrada', checkOut: 'Salida', adults: 'Adultos', children: 'Niños', childAge: 'Edad del niño {n}', search: 'Buscar',
    validUntil: 'Válido hasta el {date}', minNights: 'Mín. {n} noches', upTo: 'Hasta {n} personas', adultsOnly: 'Solo adultos',
    fromTotal: '{price} por {n} noches', totalIncl: 'Total por {n} noches, impuestos incluidos', freeCancel: 'Cancelación gratuita hasta {h} h antes de la llegada',
    nonRefundable: 'No reembolsable', continue: 'Continuar con la reserva', aiNotice: 'Esta página se ha creado con IA',
    whyYouSee: 'Por qué ves esto', optOut: 'Ver la página estándar', reviews: 'Lo que dicen los huéspedes', minutes: '{n} min',
    bestPrice: 'Mejor precio reservando directo', securePayment: 'Pago seguro', directSupport: 'Atención del equipo del hotel', freeCancellation: 'Cancelación gratuita',
    sunny: 'Soleado', cloudy: 'Nublado', rain: 'Lluvia', weatherIn: 'El tiempo en {city}'
  },
  de: {
    checkIn: 'Anreise', checkOut: 'Abreise', adults: 'Erwachsene', children: 'Kinder', childAge: 'Alter Kind {n}', search: 'Suchen',
    validUntil: 'Gültig bis {date}', minNights: 'Mind. {n} Nächte', upTo: 'Bis zu {n} Gäste', adultsOnly: 'Nur für Erwachsene',
    fromTotal: '{price} für {n} Nächte', totalIncl: 'Gesamt für {n} Nächte, inkl. Steuern', freeCancel: 'Kostenlose Stornierung bis {h} Std. vor Anreise',
    nonRefundable: 'Nicht erstattbar', continue: 'Weiter zur Buchung', aiNotice: 'Diese Seite wurde mit KI zusammengestellt',
    whyYouSee: 'Warum Sie das sehen', optOut: 'Standardseite anzeigen', reviews: 'Das sagen unsere Gäste', minutes: '{n} Min.',
    bestPrice: 'Bester Preis bei Direktbuchung', securePayment: 'Sichere Zahlung', directSupport: 'Hilfe vom Hotelteam', freeCancellation: 'Kostenlose Stornierung',
    sunny: 'Sonnig', cloudy: 'Bewölkt', rain: 'Regen', weatherIn: 'Wetter in {city}'
  },
  fr: {
    checkIn: 'Arrivée', checkOut: 'Départ', adults: 'Adultes', children: 'Enfants', childAge: 'Âge de l’enfant {n}', search: 'Rechercher',
    validUntil: 'Valable jusqu’au {date}', minNights: 'Min. {n} nuits', upTo: 'Jusqu’à {n} personnes', adultsOnly: 'Adultes uniquement',
    fromTotal: '{price} pour {n} nuits', totalIncl: 'Total pour {n} nuits, taxes incluses', freeCancel: 'Annulation gratuite jusqu’à {h} h avant l’arrivée',
    nonRefundable: 'Non remboursable', continue: 'Continuer la réservation', aiNotice: 'Cette page a été composée avec l’IA',
    whyYouSee: 'Pourquoi vous voyez ceci', optOut: 'Voir la page standard', reviews: 'L’avis de nos clients', minutes: '{n} min',
    bestPrice: 'Meilleur prix en direct', securePayment: 'Paiement sécurisé', directSupport: 'L’équipe de l’hôtel à votre écoute', freeCancellation: 'Annulation gratuite',
    sunny: 'Ensoleillé', cloudy: 'Nuageux', rain: 'Pluie', weatherIn: 'Météo à {city}'
  }
} as const

export type MessageKey = keyof typeof MESSAGES.en

export interface HotelMeta {
  locale: string
  currency: string
  t: (key: MessageKey, params?: Record<string, string | number>) => string
  money: (cents: number) => string
  date: (iso: string) => string
}

export function createHotelMeta(locale = 'en-GB', currency = 'EUR'): HotelMeta {
  const lang = locale.slice(0, 2) as keyof typeof MESSAGES
  const messages = MESSAGES[Object.hasOwn(MESSAGES, lang) ? lang : 'en']
  const moneyFormat = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 })
  const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return {
    locale,
    currency,
    t: (key, params = {}) => messages[key].replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? `{${k}}`)),
    money: cents => moneyFormat.format(cents / 100),
    date: iso => dateFormat.format(new Date(`${iso}T00:00:00Z`))
  }
}

/** Locale and currency of the surface (`/meta` in its data model). */
export function useHotelMeta(): HotelMeta {
  const ctx = inject(A2uiSurfaceKey, undefined)
  const meta = ctx?.surface.dataModel.get('/meta') as { locale?: string, currency?: string } | undefined
  return createHotelMeta(meta?.locale, meta?.currency)
}

/** `half-board` → `Half board`: readable fallback for data ids. */
export function humanize(id: string): string {
  const text = id.replace(/[-_]+/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
