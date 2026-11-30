import { describe, expect, it } from 'vitest'
import { describeAudience } from '../../server/personalization/audience'
import { readRequestContext } from '../../server/personalization/request-context'
import { getPersona } from '../../server/mocks/personas'
import type { PersonalizationInput } from '../../shared/profile/schema'

const input = (id: Parameters<typeof getPersona>[0]): PersonalizationInput => structuredClone(getPersona(id).input)
const dim = (report: ReturnType<typeof describeAudience>, id: string) => report.dimensions.find(d => d.id === id)!

describe('describeAudience', () => {
  it('cold start: only request context is known, so targeting is low and the trip type is neutral', () => {
    const report = describeAudience(input('cold-start'))
    expect(dim(report, 'tripType')).toMatchObject({ value: null, confidence: 0 })
    expect(dim(report, 'language')).toMatchObject({ value: 'en-GB' })
    expect(report.signals.every(s => s.source === 'request')).toBe(true)
    expect(report.targeting).toBeGreaterThan(0.1)
    expect(report.targeting).toBeLessThan(0.3)
  })

  it('German family: the search with children makes family the target, with high confidence', () => {
    const report = describeAudience(input('family-de'))
    expect(report.tripTypes[0]).toMatchObject({ type: 'family' })
    expect(dim(report, 'tripType').value).toBe('family')
    expect(dim(report, 'tripType').confidence).toBeGreaterThan(0.85)
    expect(dim(report, 'party').value).toBe('2 adults, 2 children (5, 9)')
    expect(dim(report, 'lengthOfStay').value).toBe('week')
    expect(dim(report, 'leadTime').value).toBe('planner')
    expect(dim(report, 'hotel').value).toBe('uai-mallorca-family')
    expect(report.targeting).toBeGreaterThan(0.7)
  })

  it('every signal says where it came from and on what basis', () => {
    const report = describeAudience(input('family-de'))
    const search = report.signals.find(s => s.id === 'search.party')!
    expect(search).toMatchObject({ source: 'session', basis: 'session', used: true })
    expect(report.signals.find(s => s.id === 'request.campaign')).toMatchObject({ source: 'request', basis: 'per-request', value: 'family-resort-mallorca' })
  })

  it('Madrid traveller: the consented network profile gives business, loyalty and budget', () => {
    const report = describeAudience(input('business-madrid'))
    expect(dim(report, 'tripType').value).toBe('business')
    expect(dim(report, 'loyalty').value).toBe('silver')
    expect(dim(report, 'budget').value).toBe('mid')
    expect(dim(report, 'hotel').value).toBe('uai-madrid-ifema')
  })

  it('without personalisation consent, network signals are listed as not used and add nothing', () => {
    const withConsent = describeAudience(input('business-madrid'))
    const p = input('business-madrid')
    p.network!.consent.personalization = false
    const report = describeAudience(p)
    const network = report.signals.filter(s => s.source === 'network')
    expect(network.length).toBeGreaterThan(0)
    expect(network.every(s => !s.used && s.weight === 0)).toBe(true)
    expect(dim(report, 'loyalty').value).toBeNull()
    expect(report.targeting).toBeLessThan(withConsent.targeting)
  })

  it('network signals the consent does not cover (brands, cross-brand) are listed as not used', () => {
    const uncovered = input('business-madrid')
    uncovered.network!.consent.brands = ['UAI Resorts S.L.']
    const report = describeAudience(uncovered)
    expect(report.signals.filter(s => s.source === 'network' && s.id !== 'network.consent').every(s => !s.used)).toBe(true)
    expect(dim(report, 'hotel').value).toBeNull()

    const oneBrand = input('business-madrid')
    oneBrand.network!.history.push({ hotelId: 'uai-costabrava-spa', type: 'booking', checkIn: '2026-08-01', nights: 3, party: { adults: 2, children: 0 } })
    oneBrand.network!.consent.crossSite = false
    const signals = describeAudience(oneBrand).signals
    const used = (id: string) => signals.find(s => s.id === id)?.used
    expect(signals.find(s => s.id === 'network.history')).toMatchObject({ used: true, value: '3 at uai-madrid-ifema, uai-sevilla-centro' })
    expect([used('network.tripPurpose'), used('network.loyalty'), used('network.interests')]).toEqual([false, false, false])
    expect(dim(describeAudience(oneBrand), 'loyalty').value).toBeNull()
  })

  it('French couple: viewing the adults-only spa suite points to a couple', () => {
    const report = describeAudience(input('couple-fr'))
    expect(dim(report, 'tripType').value).toBe('couple')
    expect(dim(report, 'interests').value).toContain('spa')
  })

  it('contradicting signals lower the confidence', () => {
    const plain = describeAudience(input('family-de'))
    const mixed = input('family-de')
    mixed.ctx.referrer = { kind: 'ad', utm: { utm_campaign: 'business-travel-madrid' } }
    const report = describeAudience(mixed)
    expect(dim(report, 'tripType').value).toBe('family')
    expect(dim(report, 'tripType').confidence).toBeLessThan(dim(plain, 'tripType').confidence)
  })

  it('keeps every confidence between 0 and 0.98', () => {
    for (const id of ['family-de', 'business-madrid', 'couple-fr', 'cold-start'] as const) {
      const report = describeAudience(input(id))
      for (const c of [report.targeting, ...report.dimensions.map(d => d.confidence), ...report.tripTypes.map(t => t.score)]) {
        expect(c).toBeGreaterThanOrEqual(0)
        expect(c).toBeLessThanOrEqual(0.98)
      }
    }
  })
})

describe('readRequestContext', () => {
  it('reads language, country, device and campaign from what the request carries', () => {
    const { ctx, readings } = readRequestContext({
      headers: {
        'accept-language': 'de-DE,de;q=0.9,en;q=0.8',
        'cf-ipcountry': 'DE',
        'sec-ch-ua-mobile': '?1',
        'sec-ch-ua-platform': '"Android"',
        'referer': 'https://www.google.com/'
      },
      query: { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'family-resort-mallorca', gclid: 'abc123' }
    })
    expect(ctx).toMatchObject({ locale: 'de-DE', market: 'DE', device: 'mobile', referrer: { kind: 'ad', utm: { utm_campaign: 'family-resort-mallorca' } } })
    expect(readings.find(r => r.id === 'platform')?.value).toBe('Android')
  })

  it('never keeps a click id, only that there was one', () => {
    const { ctx, readings } = readRequestContext({ headers: {}, query: { gclid: 'secret-click-id' } })
    expect(JSON.stringify({ ctx, readings })).not.toContain('secret-click-id')
    expect(readings.find(r => r.id === 'clickId')?.value).toBe('gclid')
  })

  it('says when a signal is not available instead of guessing', () => {
    const { ctx, readings } = readRequestContext({ headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64)' }, query: {} })
    expect(ctx.market).toBeUndefined()
    expect(readings.find(r => r.id === 'country')).toMatchObject({ value: null })
    expect(ctx.device).toBe('desktop')
    expect(ctx.referrer).toEqual({ kind: 'direct' })
  })

  it('classifies referrers: search, social, metasearch', () => {
    const kind = (referer: string) => readRequestContext({ headers: { referer }, query: {} }).ctx.referrer?.kind
    expect(kind('https://duckduckgo.com/')).toBe('search')
    expect(kind('https://l.instagram.com/')).toBe('social')
    expect(kind('https://www.trivago.es/')).toBe('meta')
  })
})
