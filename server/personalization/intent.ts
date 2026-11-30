// Deterministic intent inference (research §3): signals → segment, hotel and
// stay, plus the reasons shown in "why you see this". Rules, not a model:
// cheap, testable and explainable. The LLM only writes copy and picks layout.
//
// Priority: this session's search > what was viewed > network history (only
// what the consent covers, see consent.ts) > campaign. A campaign that matches the
// chosen segment is listed as a supporting reason.
import type { PersonalizationInput } from '../../shared/profile/schema'
import { EXPERIENCES, HOTELS, OFFERS, ROOMS } from '../mocks/network'
import { consentedNetwork } from './consent'

export type Segment = 'family' | 'couple' | 'business' | 'neutral'
export type Tier = 'context' | 'session' | 'network'

export type Reason
  = | { code: 'search', adults: number, children: number, nights: number, month: number }
    | { code: 'viewed', names: string[] }
    | { code: 'network', count: number }
    | { code: 'campaign', theme: Exclude<Segment, 'neutral'>, via: Via }

/** How the visitor arrived from the campaign, for the reason text. */
export type Via = 'ad' | 'email' | 'social' | 'link'

export interface Intent {
  segment: Segment
  hotelId: string
  stay?: { checkIn: string, checkOut: string, adults: number, children: number[] }
  reasons: Reason[]
  /** Profile tiers the decision used (for the notice and for consent checks). */
  tiers: Tier[]
}

const DEFAULT_HOTEL: Record<Segment, string> = {
  family: 'uai-mallorca-family',
  couple: 'uai-costabrava-spa',
  business: 'uai-madrid-ifema',
  neutral: 'uai-sevilla-centro'
}

const DAY_MS = 86_400_000

function utc(date: string): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
}

function isoDate(t: number): string {
  return new Date(t).toISOString().slice(0, 10)
}

function segmentOfHotel(hotelId: string): Segment {
  const tags = HOTELS.find(h => h.id === hotelId)?.tags ?? []
  if (tags.includes('family')) return 'family'
  if (tags.includes('couple')) return 'couple'
  if (tags.includes('business')) return 'business'
  return 'neutral'
}

// Whole words of utm_campaign, so `spain-summer` is not read as `spa`.
const CAMPAIGN_WORDS: Array<[Exclude<Segment, 'neutral'>, string[]]> = [
  ['family', ['family', 'families', 'kids', 'familie', 'familia', 'famille']],
  ['couple', ['couple', 'couples', 'romantic', 'spa', 'honeymoon', 'adults']],
  ['business', ['business', 'corporate', 'convention', 'mice']]
]

function campaignTheme(input: PersonalizationInput): Exclude<Segment, 'neutral'> | undefined {
  const words = (input.ctx.referrer?.utm?.utm_campaign ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u)
  return CAMPAIGN_WORDS.find(([, list]) => list.some(w => words.includes(w)))?.[0]
}

function via(input: PersonalizationInput): Via {
  const kind = input.ctx.referrer?.kind
  return kind === 'ad' || kind === 'email' || kind === 'social' ? kind : 'link'
}

/** Most frequent value; ties go to the earliest. */
function mode<T>(values: T[]): T | undefined {
  let best: T | undefined
  let bestCount = 0
  for (const v of values) {
    const count = values.filter(x => x === v).length
    if (count > bestCount) {
      best = v
      bestCount = count
    }
  }
  return best
}

function lowerMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor((sorted.length - 1) / 2)]!
}

function fromSearch(input: PersonalizationInput): Omit<Intent, 'tiers'> | undefined {
  const search = input.session.searches.at(-1)
  if (!search) return undefined
  const nights = Math.round((utc(search.checkOut) - utc(search.checkIn)) / DAY_MS)
  const weekday = new Date(utc(search.checkIn)).getUTCDay()
  const segment: Segment = search.children.length > 0
    ? 'family'
    : search.adults === 2
      ? 'couple'
      : search.adults === 1 && weekday >= 1 && weekday <= 4 && nights <= 3 ? 'business' : 'neutral'
  return {
    segment,
    hotelId: search.hotelId ?? DEFAULT_HOTEL[segment],
    stay: { checkIn: search.checkIn, checkOut: search.checkOut, adults: search.adults, children: [...search.children] },
    reasons: [{ code: 'search', adults: search.adults, children: search.children.length, nights, month: Number(search.checkIn.slice(5, 7)) }]
  }
}

function fromViewed(input: PersonalizationInput): Omit<Intent, 'tiers'> | undefined {
  const items = input.session.viewed
    .map((v) => {
      const item = v.kind === 'room' ? ROOMS.find(r => r.id === v.id) : v.kind === 'offer' ? OFFERS.find(o => o.id === v.id) : EXPERIENCES.find(x => x.id === v.id)
      return item ? { ...v, name: item.name, hotelId: item.hotelId } : undefined
    })
    .filter(v => v !== undefined)
  if (!items.length) return undefined
  const top = items.reduce((a, b) => (b.dwellMs > a.dwellMs ? b : a))
  return { segment: segmentOfHotel(top.hotelId), hotelId: top.hotelId, reasons: [{ code: 'viewed', names: items.map(i => i.name) }] }
}

function fromNetwork(input: PersonalizationInput): Omit<Intent, 'tiers'> | undefined {
  const network = consentedNetwork(input.network)
  if (!network?.history.length) return undefined
  const hotelId = mode(network.history.map(h => h.hotelId))!
  const purpose = network.inferred?.tripPurpose
  // Without a usable trip purpose, the hotel the visitor keeps choosing says it.
  const segment: Segment = purpose === 'business' || purpose === 'family' || purpose === 'couple'
    ? purpose
    : purpose ? 'neutral' : segmentOfHotel(hotelId)
  const adults = mode(network.history.map(h => h.party.adults)) ?? 2
  const withChildren = network.history.some(h => h.party.children > 0)
  const lead = network.inferred?.leadTimeDays
  const stay = lead !== undefined && !withChildren
    ? (() => {
        const checkIn = utc(input.ctx.localTime.slice(0, 10)) + lead * DAY_MS
        const nights = lowerMedian(network.history.map(h => h.nights))
        return { checkIn: isoDate(checkIn), checkOut: isoDate(checkIn + nights * DAY_MS), adults, children: [] }
      })()
    : undefined
  return { segment, hotelId, stay, reasons: [{ code: 'network', count: network.history.length }] }
}

export function inferIntent(input: PersonalizationInput): Intent {
  const theme = campaignTheme(input)
  const decided = fromSearch(input) ?? fromViewed(input) ?? fromNetwork(input)
    ?? (theme ? { segment: theme, hotelId: DEFAULT_HOTEL[theme], reasons: [] } : undefined)
    ?? { segment: 'neutral' as const, hotelId: DEFAULT_HOTEL.neutral, reasons: [] }

  const reasons: Reason[] = [...decided.reasons]
  if (theme && theme === decided.segment) reasons.push({ code: 'campaign', theme, via: via(input) })

  const used = new Set<Tier>(reasons.map(r => r.code === 'campaign' ? 'context' : r.code === 'network' ? 'network' : 'session'))
  const tiers = (['context', 'session', 'network'] as const).filter(t => used.has(t))
  return { ...decided, reasons, tiers }
}

// ---------------------------------------------------------------------------
// "Why you see this" text, in the visitor language (en fallback).

type Lang = 'en' | 'es' | 'de' | 'fr'

const WORDS: Record<Lang, { adult: [string, string], child: [string, string], night: [string, string], inMonth: string }> = {
  en: { adult: ['adult', 'adults'], child: ['child', 'children'], night: ['night', 'nights'], inMonth: 'in' },
  es: { adult: ['adulto', 'adultos'], child: ['niño', 'niños'], night: ['noche', 'noches'], inMonth: 'en' },
  de: { adult: ['Erwachsener', 'Erwachsene'], child: ['Kind', 'Kinder'], night: ['Nacht', 'Nächte'], inMonth: 'im' },
  fr: { adult: ['adulte', 'adultes'], child: ['enfant', 'enfants'], night: ['nuit', 'nuits'], inMonth: 'en' }
}

const TEMPLATES: Record<Lang, Record<Reason['code'], string>> = {
  en: { search: 'Your search: {party}', viewed: 'You looked at: {names}', network: 'Your {count} previous stays at network hotels (with your consent)', campaign: 'You came from {via} about {theme}' },
  es: { search: 'Tu búsqueda: {party}', viewed: 'Has visto: {names}', network: 'Tus {count} estancias anteriores en hoteles de la red (con tu consentimiento)', campaign: 'Llegaste desde {via} sobre {theme}' },
  de: { search: 'Ihre Suche: {party}', viewed: 'Sie haben sich angesehen: {names}', network: 'Ihre {count} früheren Aufenthalte in Hotels des Netzwerks (mit Ihrer Einwilligung)', campaign: 'Sie kamen über {via} zu {theme}' },
  fr: { search: 'Votre recherche : {party}', viewed: 'Vous avez consulté : {names}', network: 'Vos {count} séjours précédents dans les hôtels du réseau (avec votre accord)', campaign: 'Vous venez d’{via} sur les {theme}' }
}

const VIAS: Record<Lang, Record<Via, string>> = {
  en: { ad: 'an ad', email: 'an email', social: 'a post', link: 'a link' },
  es: { ad: 'un anuncio', email: 'un email', social: 'una publicación', link: 'un enlace' },
  de: { ad: 'eine Anzeige', email: 'eine E-Mail', social: 'einen Beitrag', link: 'einen Link' },
  fr: { ad: 'une annonce', email: 'un e-mail', social: 'une publication', link: 'un lien' }
}

const THEMES: Record<Lang, Record<Exclude<Segment, 'neutral'>, string>> = {
  en: { family: 'family holidays', couple: 'holidays for two', business: 'business travel' },
  es: { family: 'vacaciones en familia', couple: 'escapadas en pareja', business: 'viajes de trabajo' },
  de: { family: 'Familienurlaub', couple: 'Urlaub zu zweit', business: 'Geschäftsreisen' },
  fr: { family: 'vacances en famille', couple: 'escapades à deux', business: 'voyages d’affaires' }
}

export function reasonText(reason: Reason, locale: string): string {
  const prefix = locale.slice(0, 2)
  const lang: Lang = prefix === 'es' || prefix === 'de' || prefix === 'fr' ? prefix : 'en'
  const w = WORDS[lang]
  const count = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`
  const fill = (params: Record<string, string | number>) =>
    TEMPLATES[lang][reason.code].replace(/\{(\w+)\}/g, (_, k: string) => String(params[k]))
  switch (reason.code) {
    case 'search': {
      const month = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : locale, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2027, reason.month - 1, 15))
      const party = [count(reason.adults, w.adult), ...(reason.children ? [count(reason.children, w.child)] : []), `${count(reason.nights, w.night)} ${w.inMonth} ${month}`]
      return fill({ party: party.join(', ') })
    }
    case 'viewed':
      return fill({ names: reason.names.join(', ') })
    case 'network':
      return fill({ count: reason.count })
    case 'campaign':
      return fill({ theme: THEMES[lang][reason.theme], via: VIAS[lang][reason.via] })
  }
}
