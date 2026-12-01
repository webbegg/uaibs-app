import { describe, expect, it } from 'vitest'
import { inferIntent, reasonText } from '../../server/personalization/intent'
import { getPersona } from '../../server/mocks/personas'
import type { PersonalizationInput } from '../../shared/profile/schema'

const input = (id: Parameters<typeof getPersona>[0]): PersonalizationInput => structuredClone(getPersona(id).input)

describe('inferIntent', () => {
  it('German family: search with children → family, the searched hotel and stay', () => {
    const intent = inferIntent(input('family-de'))
    expect(intent.segment).toBe('family')
    expect(intent.hotelId).toBe('uai-mallorca-family')
    expect(intent.stay).toEqual({ checkIn: '2027-08-02', checkOut: '2027-08-09', adults: 2, children: [5, 9] })
    expect(intent.reasons.map(r => r.code)).toEqual(['search', 'campaign'])
    expect(intent.tiers).toEqual(['context', 'session'])
  })

  it('Madrid traveller with consent: network history → business, usual hotel, usual stay', () => {
    const intent = inferIntent(input('business-madrid'))
    expect(intent.segment).toBe('business')
    expect(intent.hotelId).toBe('uai-madrid-ifema')
    // localTime 2027-03-15 + 6 days lead time, median 2 nights, 1 adult.
    expect(intent.stay).toEqual({ checkIn: '2027-03-21', checkOut: '2027-03-23', adults: 1, children: [] })
    expect(intent.reasons.map(r => r.code)).toEqual(['network'])
    expect(intent.tiers).toEqual(['network'])
  })

  it('ignores the network profile without personalisation consent', () => {
    const noConsent = input('business-madrid')
    noConsent.network!.consent.personalization = false
    const intent = inferIntent(noConsent)
    expect(intent.segment).toBe('neutral')
    expect(intent.tiers).not.toContain('network')
    expect(intent.reasons).toEqual([])
  })

  it('ignores past stays at hotels of brands the consent does not cover', () => {
    const resortsOnly = input('business-madrid')
    // Madrid and Sevilla are UAI Urban Hotels S.A.
    resortsOnly.network!.consent.brands = ['UAI Resorts S.L.']
    const intent = inferIntent(resortsOnly)
    expect(intent.tiers).not.toContain('network')
    expect(intent.segment).toBe('neutral')
  })

  it('without cross-brand consent, uses the stays of one brand and no network-wide inferences', () => {
    const i = input('business-madrid')
    // A stay at a UAI Resorts S.L. hotel, next to three at UAI Urban Hotels S.A.
    i.network!.history.push({ hotelId: 'uai-costabrava-spa', type: 'booking', checkIn: '2026-08-01', nights: 3, party: { adults: 2, children: 0 } })
    expect(inferIntent(i).reasons).toEqual([{ code: 'network', count: 4 }])

    i.network!.consent.crossSite = false
    const intent = inferIntent(i)
    expect(intent.hotelId).toBe('uai-madrid-ifema')
    expect(intent.reasons).toEqual([{ code: 'network', count: 3 }])
    // The trip purpose and lead time span the network: the segment comes from the hotel, and no stay is guessed.
    expect(intent.segment).toBe('business')
    expect(intent.stay).toBeUndefined()
  })

  it('French couple: viewed the spa suite → couple at the spa hotel, no stay yet', () => {
    const intent = inferIntent(input('couple-fr'))
    expect(intent.segment).toBe('couple')
    expect(intent.hotelId).toBe('uai-costabrava-spa')
    expect(intent.stay).toBeUndefined()
    expect(intent.reasons.map(r => r.code)).toEqual(['viewed'])
    expect(intent.tiers).toEqual(['session'])
  })

  it('cold start: neutral, default hotel, no reasons', () => {
    const intent = inferIntent(input('cold-start'))
    expect(intent).toMatchObject({ segment: 'neutral', hotelId: 'uai-sevilla-centro', reasons: [], tiers: [] })
  })

  it('this session beats history: a search with kids makes the business traveller a family', () => {
    const mixed = input('business-madrid')
    mixed.session.searches.push({ checkIn: '2027-07-10', checkOut: '2027-07-17', adults: 2, children: [4], at: '2027-03-15T08:45:00+01:00' })
    const intent = inferIntent(mixed)
    expect(intent.segment).toBe('family')
    expect(intent.hotelId).toBe('uai-mallorca-family')
    expect(intent.reasons[0]!.code).toBe('search')
  })

  it('a two-adult search is a couple; one adult on a weekday is business', () => {
    const couple = input('cold-start')
    couple.session.searches.push({ checkIn: '2027-06-04', checkOut: '2027-06-06', adults: 2, children: [], at: '2027-03-15T12:00:00+00:00' })
    expect(inferIntent(couple).segment).toBe('couple')
    const solo = input('cold-start')
    solo.session.searches.push({ checkIn: '2027-03-23', checkOut: '2027-03-24', adults: 1, children: [], at: '2027-03-15T12:00:00+00:00' })
    expect(inferIntent(solo)).toMatchObject({ segment: 'business', hotelId: 'uai-madrid-ifema' })
  })

  it('matches campaign themes as whole words only', () => {
    const spain = input('cold-start')
    spain.ctx.referrer = { kind: 'ad', utm: { utm_campaign: 'spain-summer' } }
    expect(inferIntent(spain)).toMatchObject({ segment: 'neutral', reasons: [], tiers: [] })
    const spa = input('cold-start')
    spa.ctx.referrer = { kind: 'email', utm: { utm_campaign: 'newsletter_spa_weekend' } }
    expect(inferIntent(spa)).toMatchObject({ segment: 'couple', reasons: [{ code: 'campaign', theme: 'couple', via: 'email' }] })
  })

  it('is deterministic', () => {
    expect(inferIntent(input('family-de'))).toEqual(inferIntent(input('family-de')))
  })
})

describe('reasonText', () => {
  it('describes each reason in the visitor language', () => {
    const family = inferIntent(input('family-de'))
    expect(family.reasons.map(r => reasonText(r, 'de-DE'))).toEqual([
      'Ihre Suche: 2 Erwachsene, 2 Kinder, 7 Nächte im August',
      'Sie kamen über eine Anzeige zu Familienurlaub'
    ])
    const business = inferIntent(input('business-madrid'))
    expect(reasonText(business.reasons[0]!, 'es-ES')).toBe('Tus 3 estancias anteriores en hoteles de la red (con tu consentimiento)')
    const couple = inferIntent(input('couple-fr'))
    expect(reasonText(couple.reasons[0]!, 'fr-FR')).toBe('Vous avez consulté : Spa Suite with Private Terrace, Seven-course tasting menu')
  })

  it('uses singular forms and names the referrer kind', () => {
    const solo = input('cold-start')
    solo.session.searches.push({ checkIn: '2027-03-23', checkOut: '2027-03-24', adults: 1, children: [], at: '2027-03-15T12:00:00+00:00' })
    expect(reasonText(inferIntent(solo).reasons[0]!, 'en-GB')).toBe('Your search: 1 adult, 1 night in March')
    const kid = input('cold-start')
    kid.session.searches.push({ checkIn: '2027-07-10', checkOut: '2027-07-12', adults: 2, children: [4], at: '2027-03-15T12:00:00+00:00' })
    expect(reasonText(inferIntent(kid).reasons[0]!, 'es-ES')).toBe('Tu búsqueda: 2 adultos, 1 niño, 2 noches en julio')
    expect(reasonText({ code: 'campaign', theme: 'family', via: 'email' }, 'en-GB')).toBe('You came from an email about family holidays')
    expect(reasonText({ code: 'campaign', theme: 'couple', via: 'social' }, 'fr-FR')).toBe('Vous venez d’une publication sur les escapades à deux')
    expect(reasonText({ code: 'campaign', theme: 'business', via: 'link' }, 'de-DE')).toBe('Sie kamen über einen Link zu Geschäftsreisen')
  })

  it('falls back to English for other locales', () => {
    const family = inferIntent(input('family-de'))
    expect(reasonText(family.reasons[0]!, 'it-IT')).toBe('Your search: 2 adults, 2 children, 7 nights in August')
  })
})
