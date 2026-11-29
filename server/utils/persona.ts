import type { H3Event } from 'h3'
import { getPersona, pickPersonaId, type Persona } from '../mocks/personas'

export const PERSONA_COOKIE = 'uaibs_persona'

/**
 * The demo persona for this request: `?persona=` (remembered in a cookie),
 * then the cookie, then cold start. Stands in for the real ContextResolver
 * and ProfileStore until those exist.
 */
export function personaForEvent(event: H3Event): Persona {
  const query = getQuery(event).persona
  const id = pickPersonaId({ query, cookie: getCookie(event, PERSONA_COOKIE) })
  if (query !== undefined) setCookie(event, PERSONA_COOKIE, id, { path: '/', sameSite: 'lax', httpOnly: false })
  return getPersona(id)
}
