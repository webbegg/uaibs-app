// Four demo personas (research §3). Each is a full PersonalizationInput, as
// the server would assemble it. All of it is mock data: no real visitor is
// profiled and nothing here is derived from a browser fingerprint.
import type { PersonalizationInput } from '../../shared/profile/schema'

export const PERSONA_IDS = ['family-de', 'business-madrid', 'couple-fr', 'cold-start'] as const
export type PersonaId = typeof PERSONA_IDS[number]

export interface Persona {
  id: PersonaId
  label: string
  description: string
  input: PersonalizationInput
}

const PERSONAS: Record<PersonaId, Persona> = {
  'family-de': {
    id: 'family-de',
    label: 'German family (anonymous)',
    description: 'de-DE, mobile, came from a family-resort ad, searched 7 nights in August for 2 adults + 2 kids. No consent, no network profile.',
    input: {
      ctx: {
        locale: 'de-DE',
        market: 'DE',
        city: 'Köln',
        device: 'mobile',
        referrer: { kind: 'ad', utm: { utm_source: 'google', utm_campaign: 'family-resort-mallorca' } },
        localTime: '2027-03-14T20:15:00+01:00'
      },
      session: {
        searches: [{ hotelId: 'uai-mallorca-family', checkIn: '2027-08-02', checkOut: '2027-08-09', adults: 2, children: [5, 9], at: '2027-03-14T20:16:30+01:00' }],
        viewed: [{ kind: 'room', id: 'mallorca-family-suite', dwellMs: 42_000 }],
        clicked: []
      }
    }
  },
  'business-madrid': {
    id: 'business-madrid',
    label: 'Madrid business traveller (consented)',
    description: 'es-ES, desktop, 8:40 local time. Logged-in member with consent; three past weekday stays at network city hotels.',
    input: {
      ctx: {
        locale: 'es-ES',
        market: 'ES',
        city: 'Barcelona',
        device: 'desktop',
        referrer: { kind: 'direct' },
        localTime: '2027-03-15T08:40:00+01:00'
      },
      session: { searches: [], viewed: [], clicked: [] },
      network: {
        networkId: 'nw_7f3a9c2e',
        consent: { personalization: true, crossSite: true, at: '2026-10-02T09:12:00+02:00', brands: ['UAI Urban Hotels S.A.', 'UAI Resorts S.L.'] },
        history: [
          { hotelId: 'uai-madrid-ifema', type: 'booking', checkIn: '2026-11-17', nights: 2, party: { adults: 1, children: 0 }, roomType: 'madrid-executive', ratePlan: 'flex', spendTier: 'mid' },
          { hotelId: 'uai-madrid-ifema', type: 'booking', checkIn: '2027-01-20', nights: 1, party: { adults: 1, children: 0 }, roomType: 'madrid-executive', ratePlan: 'flex', spendTier: 'mid' },
          { hotelId: 'uai-sevilla-centro', type: 'booking', checkIn: '2027-02-10', nights: 2, party: { adults: 1, children: 0 }, roomType: 'sevilla-patio', ratePlan: 'flex', spendTier: 'mid' }
        ],
        inferred: { tripPurpose: 'business', leadTimeDays: 6, preferredBoard: 'BB', interests: ['coworking', 'late-checkout'] },
        loyaltyTier: 'silver'
      }
    }
  },
  'couple-fr': {
    id: 'couple-fr',
    label: 'French couple (first visit)',
    description: 'fr-FR, direct traffic on a Friday evening, looked at the adults-only spa hotel. Sunny forecast at the destination.',
    input: {
      ctx: {
        locale: 'fr-FR',
        market: 'FR',
        city: 'Lyon',
        device: 'desktop',
        referrer: { kind: 'direct' },
        localTime: '2027-05-21T19:05:00+02:00'
      },
      session: {
        searches: [],
        viewed: [{ kind: 'room', id: 'costabrava-spa-suite', dwellMs: 18_000 }, { kind: 'experience', id: 'costabrava-tasting-menu', dwellMs: 9_000 }],
        clicked: []
      }
    }
  },
  'cold-start': {
    id: 'cold-start',
    label: 'Cold start (no signals)',
    description: 'No referrer, no session, no profile. Also what crawlers see: the neutral default page.',
    input: {
      ctx: { locale: 'en-GB', market: 'GB', device: 'desktop', localTime: '2027-03-15T12:00:00+00:00' },
      session: { searches: [], viewed: [], clicked: [] }
    }
  }
}

export function isPersonaId(value: unknown): value is PersonaId {
  return typeof value === 'string' && (PERSONA_IDS as readonly string[]).includes(value)
}

export function getPersona(id: PersonaId): Persona {
  return PERSONAS[id]
}

export function listPersonas(): Array<Pick<Persona, 'id' | 'label' | 'description'>> {
  return PERSONA_IDS.map(id => ({ id, label: PERSONAS[id].label, description: PERSONAS[id].description }))
}

/** `?persona=` wins over the cookie; anything unknown falls back to cold start. */
export function pickPersonaId(source: { query?: unknown, cookie?: unknown }): PersonaId {
  if (source.query !== undefined) return isPersonaId(source.query) ? source.query : 'cold-start'
  return isPersonaId(source.cookie) ? source.cookie : 'cold-start'
}
