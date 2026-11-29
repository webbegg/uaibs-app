import { describe, expect, it } from 'vitest'
import { personalizationInputSchema } from '../../shared/profile/schema'
import { PERSONA_IDS, getPersona, pickPersonaId } from '../../server/mocks/personas'
import { HOTELS } from '../../server/mocks/network'

describe('personas', () => {
  it('ships the four demo personas', () => {
    expect(PERSONA_IDS).toEqual(['family-de', 'business-madrid', 'couple-fr', 'cold-start'])
  })

  it.each(PERSONA_IDS)('%s is a valid PersonalizationInput', (id) => {
    expect(() => personalizationInputSchema.parse(getPersona(id).input)).not.toThrow()
  })

  it('only the consented business traveller carries a network profile', () => {
    const withNetwork = PERSONA_IDS.filter(id => getPersona(id).input.network)
    expect(withNetwork).toEqual(['business-madrid'])
    const network = getPersona('business-madrid').input.network!
    expect(network.consent.personalization).toBe(true)
    // History only references hotels that exist in the network.
    for (const h of network.history) expect(HOTELS.map(x => x.id)).toContain(h.hotelId)
  })

  it('the network profile is keyed on a pseudonymous id, never a fingerprint', () => {
    const keys = JSON.stringify(getPersona('business-madrid').input.network)
    expect(keys).not.toMatch(/fingerprint|userAgent|canvas|ipAddress/i)
  })

  it('the schema rejects a network profile without consent data', () => {
    const input = structuredClone(getPersona('business-madrid').input)
    delete (input.network as Partial<NonNullable<typeof input.network>>).consent
    expect(personalizationInputSchema.safeParse(input).success).toBe(false)
  })

  it('cold start has no signals at all', () => {
    const { input } = getPersona('cold-start')
    expect(input.session).toEqual({ searches: [], viewed: [], clicked: [] })
    expect(input.ctx.referrer).toBeUndefined()
  })

  it('picks the persona from query, then cookie, then cold start', () => {
    expect(pickPersonaId({ query: 'couple-fr', cookie: 'family-de' })).toBe('couple-fr')
    expect(pickPersonaId({ cookie: 'family-de' })).toBe('family-de')
    expect(pickPersonaId({ query: 'nope', cookie: 'also-nope' })).toBe('cold-start')
    expect(pickPersonaId({ query: ['family-de'] })).toBe('cold-start')
    expect(pickPersonaId({})).toBe('cold-start')
  })
})
