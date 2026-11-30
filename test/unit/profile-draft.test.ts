import { describe, expect, it } from 'vitest'
import { DRAFT_TEMPLATES, draftFromInput, inputFromDraft } from '../../shared/profile/draft'
import { NETWORK_BRANDS } from '../../shared/hotel/brands'
import { HOTELS } from '../../server/mocks/network'
import { personalizationInputSchema } from '../../shared/profile/schema'
import { describeAudience } from '../../server/personalization/audience'
import { getPersona, PERSONA_IDS } from '../../server/mocks/personas'

const dims = (input: Parameters<typeof describeAudience>[0]) =>
  Object.fromEntries(describeAudience(input).dimensions.map(d => [d.id, d.value]))

describe('profile draft (audience panel builder)', () => {
  it.each(PERSONA_IDS)('%s: draft → profile is valid and targets the same audience', (id) => {
    const input = structuredClone(getPersona(id).input)
    const back = inputFromDraft(draftFromInput(input))
    expect(personalizationInputSchema.safeParse(back).success).toBe(true)
    const [a, b] = [dims(input), dims(back)]
    for (const key of ['market', 'language', 'device', 'channel', 'tripType', 'party', 'leadTime', 'lengthOfStay', 'hotel', 'loyalty'] as const) {
      expect([key, b[key]]).toEqual([key, a[key]])
    }
  })

  it('maps a draft wrapped in a proxy (the panel\'s reactive form state)', () => {
    const draft = draftFromInput(getPersona('couple-fr').input)
    const deep = <T extends object>(o: T): T => new Proxy(o, { get: (t, k) => (v => v && typeof v === 'object' ? deep(v) : v)(Reflect.get(t, k)) })
    expect(inputFromDraft(deep(draft)).session.viewed).toEqual(getPersona('couple-fr').input.session.viewed)
  })

  it('turns the search into dates, party and hotel', () => {
    const draft = draftFromInput(getPersona('cold-start').input)
    draft.search = { enabled: true, hotelId: 'uai-costabrava-spa', checkIn: '2027-06-04', nights: 2, adults: 2, childAges: [] }
    const search = inputFromDraft(draft).session.searches[0]!
    expect(search).toMatchObject({ hotelId: 'uai-costabrava-spa', checkIn: '2027-06-04', checkOut: '2027-06-06', adults: 2, children: [] })
  })

  it('a network profile without consent stays in the profile but is not used', () => {
    const draft = draftFromInput(getPersona('business-madrid').input)
    draft.network.personalization = false
    const input = inputFromDraft(draft)
    expect(input.network?.consent.personalization).toBe(false)
    expect(dims(input).loyalty).toBeNull()
  })

  it('a custom profile\'s consent names every brand of the network', () => {
    expect([...NETWORK_BRANDS].sort()).toEqual([...new Set(HOTELS.map(h => h.brand))].sort())
  })

  it('ships valid templates for audiences the personas do not cover', () => {
    expect(DRAFT_TEMPLATES.map(t => t.id)).toEqual(expect.arrayContaining(['solo', 'friends', 'last-minute-couple', 'long-stay']))
    for (const t of DRAFT_TEMPLATES) {
      const input = inputFromDraft(t.draft())
      expect(personalizationInputSchema.safeParse(input).success).toBe(true)
      expect(dims(input).tripType).toBe(t.expect)
    }
  })
})
