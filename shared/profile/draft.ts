// The flat, form-friendly shape of a visitor profile that the audience panel
// edits, and its mapping to and from PersonalizationInput. A draft keeps what
// a person can reason about (a search, a party, N past stays); the mapping
// fills in the rest. Demo only: every profile built here is fictitious.
import type { NetworkProfile, PersonalizationInput, SessionSignals, VisitContext } from './schema'

type ReferrerKind = NonNullable<VisitContext['referrer']>['kind']
type History = NetworkProfile['history'][number]

export interface ProfileDraft {
  locale: string
  market: string
  city: string
  device: VisitContext['device']
  referrer: ReferrerKind | 'none'
  campaign: string
  /** Local date and time, `YYYY-MM-DDTHH:mm`, and its UTC offset, `+01:00`. */
  localTime: string
  utcOffset: string
  search: { enabled: boolean, hotelId: string, checkIn: string, nights: number, adults: number, childAges: number[] }
  /** Kept as is from the starting profile; the panel can only clear it. */
  viewed: SessionSignals['viewed']
  network: {
    enabled: boolean
    personalization: boolean
    crossSite: boolean
    loyaltyTier: NonNullable<NetworkProfile['loyaltyTier']>
    tripPurpose: NonNullable<NonNullable<NetworkProfile['inferred']>['tripPurpose']> | ''
    leadTimeDays: number | null
    stays: number
    stayHotelId: string
    stayNights: number
    stayAdults: number
    stayChildren: number
    spendTier: NonNullable<History['spendTier']>
    ratePlan: 'flex' | 'non-refundable'
    interests: string[]
  }
}

/** The legal entities of the mock network; a custom profile's consent covers them all. */
export const NETWORK_BRANDS = ['UAI Resorts S.L.', 'UAI Urban Hotels S.A.']

const DAY_MS = 86_400_000
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const nightsBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS)

function mode<T>(values: T[], fallback: T): T {
  let best = fallback
  let bestCount = 0
  for (const v of values) {
    const count = values.filter(x => x === v).length
    if (count > bestCount) [best, bestCount] = [v, count]
  }
  return best
}

export function draftFromInput(input: PersonalizationInput): ProfileDraft {
  const { ctx, session, network } = input
  const search = session.searches.at(-1)
  const history = network?.history ?? []
  return {
    locale: ctx.locale,
    market: ctx.market,
    city: ctx.city ?? '',
    device: ctx.device,
    referrer: ctx.referrer?.kind ?? 'none',
    campaign: ctx.referrer?.utm?.utm_campaign ?? '',
    localTime: ctx.localTime.slice(0, 16),
    utcOffset: ctx.localTime.slice(19).replace('Z', '+00:00') || '+00:00',
    search: search
      ? { enabled: true, hotelId: search.hotelId ?? '', checkIn: search.checkIn, nights: nightsBetween(search.checkIn, search.checkOut), adults: search.adults, childAges: [...search.children] }
      : { enabled: false, hotelId: '', checkIn: addDays(ctx.localTime.slice(0, 10), 30), nights: 3, adults: 2, childAges: [] },
    viewed: session.viewed.map(v => ({ ...v })),
    network: {
      enabled: Boolean(network),
      personalization: network?.consent.personalization ?? true,
      crossSite: network?.consent.crossSite ?? false,
      loyaltyTier: network?.loyaltyTier ?? 'none',
      tripPurpose: network?.inferred?.tripPurpose ?? '',
      leadTimeDays: network?.inferred?.leadTimeDays ?? null,
      stays: history.length,
      stayHotelId: mode(history.map(h => h.hotelId), ''),
      stayNights: mode(history.map(h => h.nights), 2),
      stayAdults: mode(history.map(h => h.party.adults), 2),
      stayChildren: mode(history.map(h => h.party.children), 0),
      spendTier: mode(history.map(h => h.spendTier).filter(x => x !== undefined), 'mid'),
      ratePlan: mode(history.map(h => h.ratePlan === 'non-refundable' ? 'non-refundable' as const : 'flex' as const), 'flex'),
      interests: [...(network?.inferred?.interests ?? [])]
    }
  }
}

export function inputFromDraft(d: ProfileDraft): PersonalizationInput {
  const localTime = `${d.localTime}:00${d.utcOffset}`
  const today = d.localTime.slice(0, 10)
  const campaign = d.campaign.trim()
  const ctx: VisitContext = {
    locale: d.locale,
    market: d.market.toUpperCase(),
    ...(d.city.trim() && { city: d.city.trim() }),
    device: d.device,
    ...(d.referrer !== 'none' && { referrer: { kind: d.referrer, ...(campaign && { utm: { utm_campaign: campaign } }) } }),
    localTime
  }
  const s = d.search
  const session: SessionSignals = {
    searches: s.enabled
      ? [{ ...(s.hotelId && { hotelId: s.hotelId }), checkIn: s.checkIn, checkOut: addDays(s.checkIn, Math.max(1, s.nights)), adults: Math.max(1, s.adults), children: [...s.childAges], at: localTime }]
      : [],
    // Plain copies, not structuredClone: the panel passes a Vue reactive draft.
    viewed: d.viewed.map(v => ({ ...v })),
    clicked: []
  }
  const n = d.network
  if (!n.enabled) return { ctx, session }
  const history: History[] = Array.from({ length: n.stays }, (_, i) => ({
    hotelId: n.stayHotelId || 'uai-sevilla-centro',
    type: 'booking' as const,
    // One stay every two months, most recent first.
    checkIn: addDays(today, -60 * (i + 1)),
    nights: Math.max(1, n.stayNights),
    party: { adults: Math.max(1, n.stayAdults), children: Math.max(0, n.stayChildren) },
    ratePlan: n.ratePlan,
    spendTier: n.spendTier
  }))
  const inferred = {
    ...(n.tripPurpose && { tripPurpose: n.tripPurpose }),
    ...(n.leadTimeDays !== null && { leadTimeDays: Math.max(0, n.leadTimeDays) }),
    ...(n.interests.length && { interests: [...n.interests] })
  }
  return {
    ctx,
    session,
    network: {
      networkId: 'nw_demo_custom',
      consent: { personalization: n.personalization, crossSite: n.crossSite, at: localTime, brands: [...NETWORK_BRANDS] },
      history,
      ...(Object.keys(inferred).length && { inferred }),
      loyaltyTier: n.loyaltyTier
    }
  }
}

const base = (patch: (d: ProfileDraft) => void): ProfileDraft => {
  const d = draftFromInput({
    ctx: { locale: 'en-GB', market: 'GB', device: 'desktop', localTime: '2027-03-15T12:00:00+00:00' },
    session: { searches: [], viewed: [], clicked: [] }
  })
  patch(d)
  return d
}

/** Starting points for audiences the four personas do not cover. */
export const DRAFT_TEMPLATES: Array<{ id: string, label: string, description: string, expect: string, draft: () => ProfileDraft }> = [
  {
    id: 'solo',
    label: 'Solo city break',
    description: 'nl-NL, mobile, one adult, Saturday to Monday in Sevilla.',
    expect: 'solo',
    draft: () => base((d) => {
      Object.assign(d, { locale: 'nl-NL', market: 'NL', city: 'Utrecht', device: 'mobile', referrer: 'social' })
      d.search = { enabled: true, hotelId: 'uai-sevilla-centro', checkIn: '2027-04-17', nights: 2, adults: 1, childAges: [] }
    })
  },
  {
    id: 'friends',
    label: 'Friends group',
    description: 'en-IE, four adults, a week at the beach in July.',
    expect: 'group',
    draft: () => base((d) => {
      Object.assign(d, { locale: 'en-IE', market: 'IE', city: 'Dublin', referrer: 'search' })
      d.search = { enabled: true, hotelId: 'uai-mallorca-family', checkIn: '2027-07-10', nights: 7, adults: 4, childAges: [] }
    })
  },
  {
    id: 'last-minute-couple',
    label: 'Last-minute couple',
    description: 'it-IT, Friday evening on mobile, two adults for this weekend, spa campaign.',
    expect: 'couple',
    draft: () => base((d) => {
      Object.assign(d, { locale: 'it-IT', market: 'IT', city: 'Milano', device: 'mobile', referrer: 'ad', campaign: 'spa-weekend', localTime: '2027-03-19T19:30', utcOffset: '+01:00' })
      d.search = { enabled: true, hotelId: 'uai-costabrava-spa', checkIn: '2027-03-20', nights: 2, adults: 2, childAges: [] }
    })
  },
  {
    id: 'long-stay',
    label: 'Long-stay remote worker',
    description: 'en-US, consented member, three weeks in Madrid, coworking interest.',
    expect: 'business',
    draft: () => base((d) => {
      Object.assign(d, { locale: 'en-US', market: 'US', city: 'Austin', referrer: 'direct', localTime: '2027-03-15T08:10', utcOffset: '-05:00' })
      d.search = { enabled: true, hotelId: 'uai-madrid-ifema', checkIn: '2027-04-05', nights: 21, adults: 1, childAges: [] }
      Object.assign(d.network, { enabled: true, personalization: true, crossSite: true, loyaltyTier: 'member', tripPurpose: 'business', stays: 2, stayHotelId: 'uai-madrid-ifema', stayNights: 5, stayAdults: 1, interests: ['coworking'] })
    })
  }
]
