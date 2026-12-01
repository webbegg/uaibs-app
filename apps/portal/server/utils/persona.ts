import type { H3Event } from 'h3'
import { getPersona } from '../mocks/personas'
import { PROFILE_COOKIE, resolveProfile, type ActivePersona } from '../personalization/custom-profile'
import type { PersonalizationInput } from '../../shared/profile/schema'

export const PERSONA_COOKIE = 'uaibs_persona'

/**
 * The visitor profile to personalise from: the demo persona, or cold start
 * when the switcher is off, until the real ContextResolver and ProfileStore
 * exist (T10). Untrusted: composePage validates it (pageBasis).
 */
export function profileForEvent(event: H3Event): PersonalizationInput {
  return structuredClone(personaForEvent(event).input)
}

/**
 * The demo persona for this request: `?persona=` (remembered in a cookie),
 * then a custom profile from the audience panel, then the persona cookie,
 * then cold start. With the switcher off, always cold start: no query or
 * cookie can pick a mock or custom profile in a real deployment.
 */
export function personaForEvent(event: H3Event): ActivePersona {
  if (!useRuntimeConfig(event).public.personaSwitcher) return getPersona('cold-start')
  const query = getQuery(event).persona
  const persona = resolveProfile({ query, personaCookie: getCookie(event, PERSONA_COOKIE), profileCookie: getCookie(event, PROFILE_COOKIE) })
  if (query !== undefined) {
    setCookie(event, PERSONA_COOKIE, persona.id, { path: '/', sameSite: 'lax', httpOnly: false })
    deleteCookie(event, PROFILE_COOKIE, { path: '/' })
  }
  return persona
}
