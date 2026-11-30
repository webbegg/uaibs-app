// A custom visitor profile built in the demo audience panel. It travels in a
// cookie (base64url JSON, under 4 KB) so the SSR page, the stream and the
// actions all compose for it. Demo only: personaForEvent ignores it when the
// persona switcher is off. Untrusted: always re-validated.
import { personalizationInputSchema, type PersonalizationInput } from '../../shared/profile/schema'
import { getPersona, pickPersonaId, type Persona, type PersonaId } from '../mocks/personas'

export const PROFILE_COOKIE = 'uaibs_profile'
export const CUSTOM_PERSONA = 'custom'
/** Encoded size limit, so the cookie stays under the 4 KB browser limit. */
export const CUSTOM_PROFILE_MAX = 3500

export type ActivePersona = Omit<Persona, 'id'> & { id: PersonaId | typeof CUSTOM_PERSONA }

export function encodeProfile(input: PersonalizationInput): string | undefined {
  const parsed = personalizationInputSchema.safeParse(input)
  if (!parsed.success) return undefined
  const encoded = Buffer.from(JSON.stringify(parsed.data)).toString('base64url')
  return encoded.length <= CUSTOM_PROFILE_MAX ? encoded : undefined
}

export function decodeProfile(raw: unknown): PersonalizationInput | undefined {
  if (typeof raw !== 'string' || raw.length > CUSTOM_PROFILE_MAX) return undefined
  try {
    const parsed = personalizationInputSchema.safeParse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

/**
 * `?persona=` wins; then a custom profile (persona cookie `custom`); then the
 * persona cookie; then cold start. A broken custom profile is cold start.
 */
export function resolveProfile(source: { query?: unknown, personaCookie?: unknown, profileCookie?: unknown }): ActivePersona {
  if (source.query === undefined && source.personaCookie === CUSTOM_PERSONA) {
    const input = decodeProfile(source.profileCookie)
    if (!input) return getPersona('cold-start')
    return { id: CUSTOM_PERSONA, label: 'Custom profile', description: 'Built in the audience panel.', input }
  }
  return getPersona(pickPersonaId({ query: source.query, cookie: source.personaCookie }))
}
