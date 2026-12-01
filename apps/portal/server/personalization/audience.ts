// The audience report behind the debug panel: every signal in a visitor
// profile, what it says about the visitor, and how sure we are (research
// 2026-11-30-audience-signals.md). Deterministic, like inferIntent; shown to
// the team, never to guests. Confidence of a value: 1 − ∏(1 − wᵢ) over the
// signals that support it, lowered by signals for another value, max 0.98.
import type { PersonalizationInput } from '../../shared/profile/schema'
import { EXPERIENCES, HOTELS, OFFERS, ROOMS } from '../mocks/network'
import { consentedNetwork } from './consent'

export type SignalSource = 'request' | 'session' | 'network'
/** Why we may use it: the request itself, this visit, or the visitor's consent. */
export type SignalBasis = 'per-request' | 'session' | 'consent'
export type TripType = 'family' | 'couple' | 'business' | 'solo' | 'group'
export type DimensionId
  = | 'market' | 'language' | 'device' | 'channel' | 'tripType' | 'party' | 'leadTime'
    | 'lengthOfStay' | 'stayPattern' | 'hotel' | 'budget' | 'flexibility' | 'loyalty' | 'interests'

export interface Signal {
  id: string
  label: string
  value: string
  source: SignalSource
  basis: SignalBasis
  /** How far the signal can be trusted for targeting, 0–1 (0 when not used). */
  weight: number
  /** False when the signal exists but may not be used (no consent). */
  used: boolean
  feeds: DimensionId[]
}

export interface Dimension {
  id: DimensionId
  label: string
  value: string | null
  confidence: number
  /** Ids of the signals behind the value. */
  evidence: string[]
}

export interface AudienceReport {
  signals: Signal[]
  dimensions: Dimension[]
  tripTypes: Array<{ type: TripType, score: number }>
  /** Overall targeting confidence, 0–1. */
  targeting: number
}

const CAP = 0.98
const DAY_MS = 86_400_000
const TRIP_TYPES: TripType[] = ['family', 'couple', 'business', 'solo', 'group']
const INTERESTS = new Set(['spa', 'gastronomy', 'beach', 'pool', 'sea', 'outdoor', 'culture', 'coworking', 'kids', 'wellness', 'romantic'])

/** Weights of the overall targeting %; dates average lead time and length of stay. */
const TARGETING_WEIGHTS: Array<[DimensionId | 'dates', number]> = [
  ['tripType', 0.25], ['party', 0.2], ['hotel', 0.15], ['dates', 0.15], ['market', 0.1], ['language', 0.1], ['device', 0.05]
]

const LABELS: Record<DimensionId, string> = {
  market: 'Market', language: 'Language', device: 'Device', channel: 'Channel', tripType: 'Trip type',
  party: 'Travel party', leadTime: 'Lead time', lengthOfStay: 'Length of stay', stayPattern: 'Stay pattern',
  hotel: 'Hotel', budget: 'Budget', flexibility: 'Flexibility', loyalty: 'Loyalty', interests: 'Interests'
}

const round = (n: number) => Math.round(n * 1000) / 1000
const combine = (weights: number[]) => round(Math.min(CAP, 1 - weights.reduce((p, w) => p * (1 - w), 1)))
const utc = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function partyText(adults: number, children: number[] | number): string {
  const count = Array.isArray(children) ? children.length : children
  const ages = Array.isArray(children) && count ? ` (${children.join(', ')})` : ''
  return [plural(adults, 'adult', 'adults'), ...(count ? [plural(count, 'child', 'children') + ages] : [])].join(', ')
}

const leadBucket = (days: number) => days < 7 ? 'last-minute' : days <= 30 ? 'short' : 'planner'
const stayBucket = (nights: number) => nights <= 3 ? 'short-break' : nights <= 8 ? 'week' : 'long-stay'

function tripTypeOfParty(adults: number, children: number, weekday: boolean, nights: number): TripType {
  if (children > 0) return 'family'
  if (adults === 2) return 'couple'
  if (adults >= 3) return 'group'
  return weekday && nights <= 3 ? 'business' : 'solo'
}

function mode<T>(values: T[]): T | undefined {
  return values.reduce<{ v?: T, n: number }>((best, v) => {
    const n = values.filter(x => x === v).length
    return n > best.n ? { v, n } : best
  }, { n: 0 }).v
}

/** Collects evidence per value of one dimension, then picks the best value. */
class Votes {
  private readonly votes = new Map<string, Array<{ signal: string, weight: number }>>()
  add(value: string | undefined, signal: Signal, weight = signal.weight) {
    if (value === undefined || !signal.used || weight <= 0) return
    this.votes.set(value, [...(this.votes.get(value) ?? []), { signal: signal.id, weight }])
  }

  scores(): Array<{ value: string, score: number, evidence: string[] }> {
    return [...this.votes].map(([value, list]) => ({ value, score: combine(list.map(v => v.weight)), evidence: list.map(v => v.signal) }))
      .sort((a, b) => b.score - a.score)
  }

  dimension(id: DimensionId): Dimension {
    const [best, second] = this.scores()
    if (!best) return { id, label: LABELS[id], value: null, confidence: 0, evidence: [] }
    return { id, label: LABELS[id], value: best.value, confidence: round(best.score * (1 - 0.5 * (second?.score ?? 0))), evidence: best.evidence }
  }
}

function signal(s: Omit<Signal, 'used'> & { used?: boolean }): Signal {
  const used = s.used ?? true
  return { ...s, used, weight: used ? s.weight : 0 }
}

function lookupViewed(kind: string, id: string) {
  const item = kind === 'room' ? ROOMS.find(r => r.id === id) : kind === 'offer' ? OFFERS.find(o => o.id === id) : EXPERIENCES.find(x => x.id === id)
  if (!item) return undefined
  const tags: string[] = [...item.tags, ...('adultsOnly' in item && item.adultsOnly ? ['couple'] : [])]
  return { name: item.name, hotelId: item.hotelId, tags }
}

export function describeAudience(input: PersonalizationInput): AudienceReport {
  const { ctx, session, network } = input
  const signals: Signal[] = []
  const votes = Object.fromEntries((Object.keys(LABELS) as DimensionId[]).map(id => [id, new Votes()])) as Record<DimensionId, Votes>
  const trip = new Votes()
  const add = (s: Signal) => (signals.push(s), s)

  // A. Request context.
  votes.language.add(ctx.locale, add(signal({ id: 'request.language', label: 'Accept-Language', value: ctx.locale, source: 'request', basis: 'per-request', weight: 0.9, feeds: ['language'] })))
  votes.market.add(ctx.market, add(signal({ id: 'request.country', label: 'Country (IP geo)', value: ctx.market, source: 'request', basis: 'per-request', weight: 0.85, feeds: ['market'] })))
  if (ctx.city) add(signal({ id: 'request.city', label: 'City (IP geo)', value: ctx.city, source: 'request', basis: 'per-request', weight: 0.5, feeds: [] }))
  votes.device.add(ctx.device, add(signal({ id: 'request.device', label: 'Device (client hints)', value: ctx.device, source: 'request', basis: 'per-request', weight: 0.95, feeds: ['device'] })))
  const local = new Date(ctx.localTime.slice(0, 19) + 'Z')
  const hour = local.getUTCHours()
  const weekdayLocal = local.getUTCDay() >= 1 && local.getUTCDay() <= 5
  const time = add(signal({ id: 'request.localTime', label: 'Local time', value: `${local.toUTCString().slice(0, 3)} ${ctx.localTime.slice(11, 16)}`, source: 'request', basis: 'per-request', weight: 0.2, feeds: ['tripType'] }))
  if (weekdayLocal && hour >= 7 && hour < 10 && ctx.device === 'desktop') trip.add('business', time)
  const utm = ctx.referrer?.utm ?? {}
  const referrer = ctx.referrer
    ? add(signal({ id: 'request.referrer', label: 'Referrer', value: ctx.referrer.kind, source: 'request', basis: 'per-request', weight: 0.6, feeds: ['channel'] }))
    : undefined
  if (ctx.referrer && referrer) votes.channel.add(ctx.referrer.kind, referrer)
  if (utm.utm_campaign) {
    const campaign = add(signal({ id: 'request.campaign', label: 'Campaign (utm_campaign)', value: utm.utm_campaign, source: 'request', basis: 'per-request', weight: 0.5, feeds: ['tripType', 'channel'] }))
    if (ctx.referrer) votes.channel.add(ctx.referrer.kind, campaign, 0.85)
    const words = utm.utm_campaign.toLowerCase().split(/[^\p{L}\p{N}]+/u)
    const theme: TripType | undefined = words.some(w => ['family', 'familie', 'familia', 'famille', 'kids'].includes(w))
      ? 'family'
      : words.some(w => ['couple', 'couples', 'romantic', 'spa', 'honeymoon'].includes(w))
        ? 'couple'
        : words.some(w => ['business', 'corporate', 'convention', 'mice'].includes(w)) ? 'business' : undefined
    trip.add(theme, campaign)
  }

  // B. This session.
  const search = session.searches.at(-1)
  if (search) {
    const nights = Math.round((utc(search.checkOut) - utc(search.checkIn)) / DAY_MS)
    const checkInDay = new Date(utc(search.checkIn)).getUTCDay()
    const weekday = checkInDay >= 1 && checkInDay <= 4 && checkInDay + nights <= 5
    const lead = Math.round((utc(search.checkIn) - utc(ctx.localTime.slice(0, 10))) / DAY_MS)
    const dates = add(signal({ id: 'search.dates', label: 'Searched dates', value: `${search.checkIn} → ${search.checkOut} (${plural(nights, 'night', 'nights')})`, source: 'session', basis: 'session', weight: 0.95, feeds: ['leadTime', 'lengthOfStay', 'stayPattern'] }))
    votes.leadTime.add(leadBucket(lead), dates)
    votes.lengthOfStay.add(stayBucket(nights), dates)
    votes.stayPattern.add(nights > 3 ? 'mixed' : weekday ? 'weekday' : 'weekend', dates, 0.9)
    const party = add(signal({ id: 'search.party', label: 'Searched party', value: partyText(search.adults, search.children), source: 'session', basis: 'session', weight: 0.9, feeds: ['party', 'tripType'] }))
    votes.party.add(party.value, party)
    trip.add(tripTypeOfParty(search.adults, search.children.length, weekday, nights), party, search.children.length ? 0.9 : 0.7)
    if (search.hotelId) votes.hotel.add(search.hotelId, add(signal({ id: 'search.hotel', label: 'Searched hotel', value: search.hotelId, source: 'session', basis: 'session', weight: 0.95, feeds: ['hotel'] })))
  }
  const viewed = session.viewed.map(v => ({ v, item: lookupViewed(v.kind, v.id) })).filter(x => x.item)
  const top = viewed.reduce<typeof viewed[number] | undefined>((a, b) => (!a || b.v.dwellMs > a.v.dwellMs ? b : a), undefined)
  for (const { v, item } of viewed) {
    const s = add(signal({ id: `viewed.${v.id}`, label: `Viewed ${v.kind}`, value: `${item!.name} (${Math.round(v.dwellMs / 1000)} s)`, source: 'session', basis: 'session', weight: 0.6, feeds: ['tripType', 'interests', 'hotel'] }))
    for (const t of TRIP_TYPES) if (item!.tags.includes(t)) trip.add(t, s)
    for (const tag of item!.tags) if (INTERESTS.has(tag) && tag !== 'romantic') votes.interests.add(tag, s)
    if (v === top?.v) votes.hotel.add(item!.hotelId, s, 0.7)
  }

  // C. Network profile: listed always, used only as far as the consent covers
  // it (personalisation on, the brands, cross-brand; see consent.ts).
  if (network) {
    const usable = consentedNetwork(network)
    const n = (s: Omit<Signal, 'source' | 'basis' | 'used'>, used: boolean) => add(signal({ ...s, source: 'network', basis: 'consent', used }))
    const { consent } = network
    n({ id: 'network.consent', label: 'Consent', value: `personalisation ${consent.personalization ? 'on' : 'off'}, cross-brand ${consent.crossSite ? 'on' : 'off'}, brands: ${consent.brands.join(', ')}`, weight: 0, feeds: [] }, Boolean(usable))
    // The covered stays when there are any; otherwise all, listed as not used.
    const history = usable?.history.length ? usable.history : network.history
    const repeat = history.length >= 2 ? 0.8 : 0.5
    if (history.length) {
      const h = n({ id: 'network.history', label: 'Past stays', value: `${history.length} at ${[...new Set(history.map(x => x.hotelId))].join(', ')}`, weight: repeat, feeds: ['hotel', 'party', 'lengthOfStay', 'budget', 'flexibility'] }, Boolean(usable?.history.length))
      votes.hotel.add(mode(history.map(x => x.hotelId)), h)
      const adults = mode(history.map(x => x.party.adults))!
      const children = mode(history.map(x => x.party.children))!
      votes.party.add(partyText(adults, children), h, repeat * 0.75)
      votes.lengthOfStay.add(stayBucket(mode(history.map(x => x.nights))!), h, 0.7)
      votes.budget.add(mode(history.map(x => x.spendTier).filter(x => x !== undefined)), h, 0.7)
      const plan = mode(history.map(x => x.ratePlan).filter(x => x !== undefined))
      votes.flexibility.add(plan === undefined ? undefined : plan === 'flex' ? 'flexible' : 'non-refundable', h, 0.6)
    }
    // Network-wide: used only with cross-brand consent.
    const inferred = network.inferred
    const inferredUsed = Boolean(usable?.inferred)
    if (inferred?.tripPurpose) trip.add(inferred.tripPurpose, n({ id: 'network.tripPurpose', label: 'Usual trip purpose', value: inferred.tripPurpose, weight: repeat, feeds: ['tripType'] }, inferredUsed))
    if (inferred?.leadTimeDays !== undefined) votes.leadTime.add(leadBucket(inferred.leadTimeDays), n({ id: 'network.leadTime', label: 'Usual lead time', value: plural(inferred.leadTimeDays, 'day', 'days'), weight: 0.7, feeds: ['leadTime'] }, inferredUsed))
    if (inferred?.preferredBoard) n({ id: 'network.board', label: 'Preferred board', value: inferred.preferredBoard, weight: 0.6, feeds: [] }, inferredUsed)
    if (inferred?.interests?.length) {
      const s = n({ id: 'network.interests', label: 'Interests', value: inferred.interests.join(', '), weight: 0.7, feeds: ['interests'] }, inferredUsed)
      for (const i of inferred.interests) votes.interests.add(i, s)
    }
    if (network.loyaltyTier) votes.loyalty.add(network.loyaltyTier, n({ id: 'network.loyalty', label: 'Loyalty tier', value: network.loyaltyTier, weight: 0.95, feeds: ['loyalty'] }, Boolean(usable?.loyaltyTier)))
  }

  const tripScores = trip.scores()
  const tripTypes = TRIP_TYPES.map(type => ({ type, score: tripScores.find(s => s.value === type)?.score ?? 0 })).sort((a, b) => b.score - a.score)
  const dimensions = (Object.keys(LABELS) as DimensionId[]).map((id) => {
    if (id === 'tripType') return trip.dimension('tripType')
    if (id !== 'interests') return votes[id].dimension(id)
    // Interests are a set: every supported interest, at the confidence of the best.
    const scores = votes.interests.scores()
    return { id, label: LABELS[id], value: scores.length ? scores.map(s => s.value).join(', ') : null, confidence: scores[0]?.score ?? 0, evidence: [...new Set(scores.flatMap(s => s.evidence))] }
  })
  const conf = (id: DimensionId) => dimensions.find(d => d.id === id)!.confidence
  const targeting = round(TARGETING_WEIGHTS.reduce((sum, [id, w]) => sum + w * (id === 'dates' ? (conf('leadTime') + conf('lengthOfStay')) / 2 : conf(id)), 0))
  return { signals, dimensions, tripTypes, targeting }
}

/** Hotels a custom profile can point at (for the panel's pickers). */
export const AUDIENCE_HOTELS = HOTELS.map(h => ({ id: h.id, name: h.name }))
