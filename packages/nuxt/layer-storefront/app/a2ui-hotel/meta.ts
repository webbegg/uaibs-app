import { inject } from 'vue'
import { A2uiSurfaceKey } from '#a2ui/surface/context'

// Fixed UI text of the hotel components ("chrome"). Copy written by the LLM
// arrives already in the visitor language; this covers labels and units.
const MESSAGES = {
  en: {
    checkIn: 'Check-in', checkOut: 'Check-out', adults: 'Adults', children: 'Children', childAge: 'Age of child {n}', search: 'Search',
    validUntil: 'Valid until {date}', minNights: 'Min. {n} {night}', upTo: 'Up to {n} {guest}', adultsOnly: 'Adults only',
    fromTotal: '{price} for {n} {night}', totalIncl: 'Total for {n} {night}, taxes included', freeCancel: 'Free cancellation up to {h} h before arrival',
    nonRefundable: 'Non-refundable', continue: 'Continue to booking', aiNotice: 'This page was put together with AI', ruleNotice: 'Selected for your visit',
    actionFailed: 'That did not work. Please try again.', checkoutTitle: 'Your booking', checkoutDemo: 'Payment is not part of this demo: no booking was made.', backToRooms: 'Back to the rooms',
    whyYouSee: 'Why you see this', optOut: 'Show the standard page', reviews: 'What guests say', minutes: '{n} min',
    bestPrice: 'Best price when you book direct', securePayment: 'Secure payment', directSupport: 'Help from the hotel team', freeCancellation: 'Free cancellation',
    sunny: 'Sunny', cloudy: 'Cloudy', rain: 'Rain', weatherIn: 'Weather in {city}',
    selectDates: 'Select dates', anyDates: 'Any dates', guests: 'Guests', nights: '{n} {night}', adultCount: '{n} {adult}', childCount: '{n} {child}', done: 'Done',
    size: '{n} m²', maxGuests: 'Max. {n} {guest}', unitsLeft: '{n} available', more: '+{n} more', photo: 'Photo {n} of {total}',
    lowestRate: 'Lowest rate', from: 'From', book: 'Book', forStay: 'for {n} {night}, taxes included', flexible: 'Flexible cancellation',
    nonRefundableTerms: 'The full amount is charged if you cancel.', noDatesRates: 'Choose your dates to see rates.',
    yourStay: 'Your stay', fromTime: 'from {time}', untilTime: 'until {time}', chooseRate: 'Choose a room and rate to continue', stepDates: 'Dates', stepRoom: 'Room',
    board_RO: 'Room only', board_BB: 'Bed and breakfast', board_HB: 'Half board', board_AI: 'All inclusive',
    agentActive: 'Your assistant is using this page', agentConfirmTitle: 'Your assistant wants to book this for you', cancel: 'Cancel',
    agentChanged: 'Your assistant changed this page', undo: 'Undo'
  },
  es: {
    checkIn: 'Entrada', checkOut: 'Salida', adults: 'Adultos', children: 'Niños', childAge: 'Edad del niño {n}', search: 'Buscar',
    validUntil: 'Válido hasta el {date}', minNights: 'Mín. {n} {night}', upTo: 'Hasta {n} {guest}', adultsOnly: 'Solo adultos',
    fromTotal: '{price} por {n} {night}', totalIncl: 'Total por {n} {night}, impuestos incluidos', freeCancel: 'Cancelación gratuita hasta {h} h antes de la llegada',
    nonRefundable: 'No reembolsable', continue: 'Continuar con la reserva', aiNotice: 'Esta página se ha creado con IA', ruleNotice: 'Seleccionado para tu visita',
    actionFailed: 'No ha funcionado. Inténtalo de nuevo.', checkoutTitle: 'Tu reserva', checkoutDemo: 'El pago no forma parte de esta demo: no se ha hecho ninguna reserva.', backToRooms: 'Volver a las habitaciones',
    whyYouSee: 'Por qué ves esto', optOut: 'Ver la página estándar', reviews: 'Lo que dicen los huéspedes', minutes: '{n} min',
    bestPrice: 'Mejor precio reservando directo', securePayment: 'Pago seguro', directSupport: 'Atención del equipo del hotel', freeCancellation: 'Cancelación gratuita',
    sunny: 'Soleado', cloudy: 'Nublado', rain: 'Lluvia', weatherIn: 'El tiempo en {city}',
    selectDates: 'Elige fechas', anyDates: 'Cualquier fecha', guests: 'Huéspedes', nights: '{n} {night}', adultCount: '{n} {adult}', childCount: '{n} {child}', done: 'Listo',
    size: '{n} m²', maxGuests: 'Máx. {n} {guest}', unitsLeft: '{n} disponibles', more: '+{n} más', photo: 'Foto {n} de {total}',
    lowestRate: 'Tarifa más baja', from: 'Desde', book: 'Reservar', forStay: 'por {n} {night}, impuestos incluidos', flexible: 'Cancelación flexible',
    nonRefundableTerms: 'Si cancelas, se cobra el importe total.', noDatesRates: 'Elige tus fechas para ver las tarifas.',
    yourStay: 'Tu estancia', fromTime: 'desde las {time}', untilTime: 'hasta las {time}', chooseRate: 'Elige habitación y tarifa para continuar', stepDates: 'Fechas', stepRoom: 'Habitación',
    board_RO: 'Solo alojamiento', board_BB: 'Alojamiento y desayuno', board_HB: 'Media pensión', board_AI: 'Todo incluido',
    agentActive: 'Tu asistente está usando esta página', agentConfirmTitle: 'Tu asistente quiere reservar esto por ti', cancel: 'Cancelar',
    agentChanged: 'Tu asistente ha cambiado esta página', undo: 'Deshacer'
  },
  de: {
    checkIn: 'Anreise', checkOut: 'Abreise', adults: 'Erwachsene', children: 'Kinder', childAge: 'Alter Kind {n}', search: 'Suchen',
    validUntil: 'Gültig bis {date}', minNights: 'Mind. {n} {night}', upTo: 'Bis zu {n} {guest}', adultsOnly: 'Nur für Erwachsene',
    fromTotal: '{price} für {n} {night}', totalIncl: 'Gesamt für {n} {night}, inkl. Steuern', freeCancel: 'Kostenlose Stornierung bis {h} Std. vor Anreise',
    nonRefundable: 'Nicht erstattbar', continue: 'Weiter zur Buchung', aiNotice: 'Diese Seite wurde mit KI zusammengestellt', ruleNotice: 'Für Ihren Besuch ausgewählt',
    actionFailed: 'Das hat nicht geklappt. Bitte versuchen Sie es erneut.', checkoutTitle: 'Ihre Buchung', checkoutDemo: 'Die Zahlung ist nicht Teil dieser Demo: Es wurde nichts gebucht.', backToRooms: 'Zurück zu den Zimmern',
    whyYouSee: 'Warum Sie das sehen', optOut: 'Standardseite anzeigen', reviews: 'Das sagen unsere Gäste', minutes: '{n} Min.',
    bestPrice: 'Bester Preis bei Direktbuchung', securePayment: 'Sichere Zahlung', directSupport: 'Hilfe vom Hotelteam', freeCancellation: 'Kostenlose Stornierung',
    sunny: 'Sonnig', cloudy: 'Bewölkt', rain: 'Regen', weatherIn: 'Wetter in {city}',
    selectDates: 'Reisedaten', anyDates: 'Beliebige Daten', guests: 'Gäste', nights: '{n} {night}', adultCount: '{n} {adult}', childCount: '{n} {child}', done: 'Fertig',
    size: '{n} m²', maxGuests: 'Max. {n} {guest}', unitsLeft: '{n} verfügbar', more: '+{n} weitere', photo: 'Foto {n} von {total}',
    lowestRate: 'Niedrigster Tarif', from: 'Ab', book: 'Buchen', forStay: 'für {n} {night}, inkl. Steuern', flexible: 'Flexible Stornierung',
    nonRefundableTerms: 'Bei Stornierung wird der volle Betrag berechnet.', noDatesRates: 'Wählen Sie Ihre Daten, um die Tarife zu sehen.',
    yourStay: 'Ihr Aufenthalt', fromTime: 'ab {time} Uhr', untilTime: 'bis {time} Uhr', chooseRate: 'Wählen Sie Zimmer und Tarif, um fortzufahren', stepDates: 'Daten', stepRoom: 'Zimmer',
    board_RO: 'Nur Übernachtung', board_BB: 'Übernachtung mit Frühstück', board_HB: 'Halbpension', board_AI: 'All inclusive',
    agentActive: 'Ihr Assistent nutzt diese Seite', agentConfirmTitle: 'Ihr Assistent möchte das für Sie buchen', cancel: 'Abbrechen',
    agentChanged: 'Ihr Assistent hat diese Seite geändert', undo: 'Rückgängig'
  },
  fr: {
    checkIn: 'Arrivée', checkOut: 'Départ', adults: 'Adultes', children: 'Enfants', childAge: 'Âge de l’enfant {n}', search: 'Rechercher',
    validUntil: 'Valable jusqu’au {date}', minNights: 'Min. {n} {night}', upTo: 'Jusqu’à {n} {guest}', adultsOnly: 'Adultes uniquement',
    fromTotal: '{price} pour {n} {night}', totalIncl: 'Total pour {n} {night}, taxes incluses', freeCancel: 'Annulation gratuite jusqu’à {h} h avant l’arrivée',
    nonRefundable: 'Non remboursable', continue: 'Continuer la réservation', aiNotice: 'Cette page a été composée avec l’IA', ruleNotice: 'Sélectionné pour votre visite',
    actionFailed: 'Cela n’a pas fonctionné. Veuillez réessayer.', checkoutTitle: 'Votre réservation', checkoutDemo: 'Le paiement ne fait pas partie de cette démo : aucune réservation n’a été faite.', backToRooms: 'Retour aux chambres',
    whyYouSee: 'Pourquoi vous voyez ceci', optOut: 'Voir la page standard', reviews: 'L’avis de nos clients', minutes: '{n} min',
    bestPrice: 'Meilleur prix en direct', securePayment: 'Paiement sécurisé', directSupport: 'L’équipe de l’hôtel à votre écoute', freeCancellation: 'Annulation gratuite',
    sunny: 'Ensoleillé', cloudy: 'Nuageux', rain: 'Pluie', weatherIn: 'Météo à {city}',
    selectDates: 'Choisir les dates', anyDates: 'Dates libres', guests: 'Voyageurs', nights: '{n} {night}', adultCount: '{n} {adult}', childCount: '{n} {child}', done: 'OK',
    size: '{n} m²', maxGuests: 'Max. {n} {guest}', unitsLeft: '{n} disponibles', more: '+{n} de plus', photo: 'Photo {n} sur {total}',
    lowestRate: 'Tarif le plus bas', from: 'À partir de', book: 'Réserver', forStay: 'pour {n} {night}, taxes incluses', flexible: 'Annulation flexible',
    nonRefundableTerms: 'Le montant total est facturé en cas d’annulation.', noDatesRates: 'Choisissez vos dates pour voir les tarifs.',
    yourStay: 'Votre séjour', fromTime: 'à partir de {time}', untilTime: 'jusqu’à {time}', chooseRate: 'Choisissez une chambre et un tarif pour continuer', stepDates: 'Dates', stepRoom: 'Chambre',
    board_RO: 'Chambre seule', board_BB: 'Chambre et petit-déjeuner', board_HB: 'Demi-pension', board_AI: 'Tout compris',
    agentActive: 'Votre assistant utilise cette page', agentConfirmTitle: 'Votre assistant veut réserver ceci pour vous', cancel: 'Annuler',
    agentChanged: 'Votre assistant a modifié cette page', undo: 'Annuler la modification'
  }
} as const

type Noun = 'night' | 'guest' | 'adult' | 'child'

/** Counted nouns: `{night}`, `{guest}`, `{adult}` and `{child}` agree with the `n` parameter. */
const NOUNS: Record<keyof typeof MESSAGES, Record<Noun, { one: string, other: string }>> = {
  en: { night: { one: 'night', other: 'nights' }, guest: { one: 'guest', other: 'guests' }, adult: { one: 'adult', other: 'adults' }, child: { one: 'child', other: 'children' } },
  es: { night: { one: 'noche', other: 'noches' }, guest: { one: 'persona', other: 'personas' }, adult: { one: 'adulto', other: 'adultos' }, child: { one: 'niño', other: 'niños' } },
  de: { night: { one: 'Nacht', other: 'Nächte' }, guest: { one: 'Gast', other: 'Gäste' }, adult: { one: 'Erwachsener', other: 'Erwachsene' }, child: { one: 'Kind', other: 'Kinder' } },
  fr: { night: { one: 'nuit', other: 'nuits' }, guest: { one: 'personne', other: 'personnes' }, adult: { one: 'adulte', other: 'adultes' }, child: { one: 'enfant', other: 'enfants' } }
}

export type MessageKey = keyof typeof MESSAGES.en

export const MESSAGE_KEYS = Object.keys(MESSAGES.en) as MessageKey[]

export interface HotelMeta {
  locale: string
  currency: string
  t: (key: MessageKey, params?: Record<string, string | number>) => string
  money: (cents: number) => string
  date: (iso: string) => string
  /** `Sun, 2 Aug`: compact date for the search bar and summary. */
  shortDate: (iso: string) => string
}

/** `value` if Intl accepts it for `kind`, else `fallback` (a bad `/meta` must not break the page). */
function supported(value: string, fallback: string, check: (v: string) => unknown): string {
  try {
    check(value)
    return value
  } catch {
    return fallback
  }
}

export function createHotelMeta(requestedLocale = 'en-GB', requestedCurrency = 'EUR'): HotelMeta {
  const locale = supported(requestedLocale, 'en-GB', v => new Intl.Locale(v))
  const currency = supported(requestedCurrency, 'EUR', v => new Intl.NumberFormat('en', { style: 'currency', currency: v }))
  const prefix = locale.slice(0, 2) as keyof typeof MESSAGES
  const lang = Object.hasOwn(MESSAGES, prefix) ? prefix : 'en'
  const messages = MESSAGES[lang]
  const plural = new Intl.PluralRules(lang)
  const noun = (name: string, n: unknown) => {
    const forms = NOUNS[lang][name as Noun]
    return plural.select(Number(n)) === 'one' ? forms.one : forms.other
  }
  const moneyFormat = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 })
  const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const shortDateFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  return {
    locale,
    currency,
    t: (key, params = {}) => messages[key].replace(/\{(\w+)\}/g, (_, k: string) =>
      Object.hasOwn(NOUNS[lang], k) ? noun(k, params.n) : String(params[k] ?? `{${k}}`)),
    money: cents => moneyFormat.format(cents / 100),
    date: iso => dateFormat.format(new Date(`${iso}T00:00:00Z`)),
    shortDate: iso => shortDateFormat.format(new Date(`${iso}T00:00:00Z`))
  }
}

/** Locale and currency of the surface (`/meta` in its data model). */
export function useHotelMeta(): HotelMeta {
  const ctx = inject(A2uiSurfaceKey, undefined)
  const meta = ctx?.surface.dataModel.get('/meta') as { locale?: string, currency?: string } | undefined
  return createHotelMeta(meta?.locale, meta?.currency)
}

/** Nights between two ISO dates (0 when either is missing). */
export function nightsBetween(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0
  return Math.max(0, Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000))
}

/** Board code → its label (`board_BB` → "Bed and breakfast"), or a humanized fallback. */
export function boardLabel(t: HotelMeta['t'], board: string): string {
  const key = `board_${board}` as MessageKey
  return Object.hasOwn(MESSAGES.en, key) ? t(key) : humanize(board)
}

/** `half-board` → `Half board`: readable fallback for data ids. */
export function humanize(id: string): string {
  const text = id.replace(/[-_]+/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
