import type { H3Event } from 'h3'
import { getPersona, pickPersonaId, type Persona } from '../mocks/personas'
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
 * then the cookie, then cold start. With the switcher off, always cold start:
 * no query or cookie can pick a mock profile in a real deployment.
 */
export function personaForEvent(event: H3Event): Persona {
  if (!useRuntimeConfig(event).public.personaSwitcher) return getPersona('cold-start')
  const query = getQuery(event).persona
  const id = pickPersonaId({ query, cookie: getCookie(event, PERSONA_COOKIE) })
  if (query !== undefined) setCookie(event, PERSONA_COOKIE, id, { path: '/', sameSite: 'lax', httpOnly: false })
  return getPersona(id)
}
