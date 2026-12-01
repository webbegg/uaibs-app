import { describe, expect, it } from 'vitest'
import { CUSTOM_PROFILE_MAX, decodeProfile, encodeProfile, resolveProfile } from '../../server/personalization/custom-profile'
import { getPersona } from '../../server/mocks/personas'

const family = () => structuredClone(getPersona('family-de').input)

describe('custom profile (demo panel)', () => {
  it('round-trips a valid profile through the cookie value', () => {
    const encoded = encodeProfile(family())!
    expect(encoded).toMatch(/^[\w-]+$/)
    expect(decodeProfile(encoded)).toEqual(family())
  })

  it('refuses an invalid or oversized profile', () => {
    expect(encodeProfile({ ...family(), ctx: { ...family().ctx, device: 'fridge' } } as never)).toBeUndefined()
    const big = family()
    big.session.clicked = Array.from({ length: 400 }, (_, i) => `click-${i}`)
    expect(encodeProfile(big)).toBeUndefined()
    expect(CUSTOM_PROFILE_MAX).toBeLessThan(4096)
  })

  it('treats a tampered cookie as no profile', () => {
    expect(decodeProfile('not-base64-json')).toBeUndefined()
    expect(decodeProfile(Buffer.from('{"ctx":{}}').toString('base64url'))).toBeUndefined()
  })

  it('resolves query persona, then the custom profile, then the persona cookie, then cold start', () => {
    const profile = encodeProfile(family())
    expect(resolveProfile({ query: 'couple-fr', personaCookie: 'custom', profileCookie: profile }).id).toBe('couple-fr')
    const custom = resolveProfile({ personaCookie: 'custom', profileCookie: profile })
    expect(custom).toMatchObject({ id: 'custom', input: family() })
    expect(resolveProfile({ personaCookie: 'custom', profileCookie: 'garbage' }).id).toBe('cold-start')
    expect(resolveProfile({ personaCookie: 'business-madrid' }).id).toBe('business-madrid')
    expect(resolveProfile({}).id).toBe('cold-start')
  })
})
