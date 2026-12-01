import { describe, expect, it } from 'vitest'
import { consentedNetwork } from '../../server/personalization/consent'
import { getPersona } from '../../server/mocks/personas'

const network = () => structuredClone(getPersona('business-madrid').input.network!)

describe('consentedNetwork', () => {
  it('keeps the whole profile when the consent covers every stay across brands', () => {
    expect(consentedNetwork(network())).toEqual(network())
  })

  it('keeps no network-wide inferences when no stay backs them', () => {
    const n = network()
    n.history = []
    const usable = consentedNetwork(n)!
    expect(usable.inferred).toBeUndefined()
    expect(usable.loyaltyTier).toBeUndefined()
  })
})
