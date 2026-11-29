import type { H3Event } from 'h3'
import { getPersona, pickPersonaId, type Persona } from '../mocks/personas'
import type { PersonalizationInput } from '../../shared/profile/schema'

export const PERSONA_COOKIE = 'uaibs_persona'

/**
 * The demo persona for this request: `?persona=` (remembered in a cookie),
 * then the cookie, then cold start. Stands in for the real ContextResolver
 * and ProfileStore until those exist.
 */
/**
 * The visitor profile to personalise from. Demo personas only when the
 * switcher is on; otherwise the cold-start profile, until the real
 * ContextResolver and ProfileStore exist (T9, T10).
 */
export function profileForEvent(event: H3Event): PersonalizationInput {
  const persona = useRuntimeConfig(event).public.personaSwitcher ? personaForEvent(event) : getPersona('cold-start')
  return structuredClone(persona.input)
}

export function personaForEvent(event: H3Event): Persona {
  const query = getQuery(event).persona
  const id = pickPersonaId({ query, cookie: getCookie(event, PERSONA_COOKIE) })
  if (query !== undefined) setCookie(event, PERSONA_COOKIE, id, { path: '/', sameSite: 'lax', httpOnly: false })
  return getPersona(id)
}
