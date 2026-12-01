// What the api (apps/api) answers, for its clients (the portal now; the
// extranet and the mobile app later). Types only: a client imports nothing
// that runs on the server. The api's handlers declare `satisfies` these
// types, so a change on either side fails the typecheck.
import type { AUDIENCE_HOTELS, CUSTOM_PERSONA, describeAudience, Intent, listPersonas, PersonaId, PersonalizationInput, readRequestContext } from '@uai/guests'

/** GET /api/dev/audience (demo only): the profile this request resolves to and what the page is built from. */
export interface AudienceResponse {
  current: PersonaId | typeof CUSTOM_PERSONA
  personas: ReturnType<typeof listPersonas>
  hotels: typeof AUDIENCE_HOTELS
  profile: PersonalizationInput
  audience: ReturnType<typeof describeAudience>
  intent: Pick<Intent, 'segment' | 'hotelId' | 'tiers'> & { reasons: string[] }
  request: ReturnType<typeof readRequestContext>
}
