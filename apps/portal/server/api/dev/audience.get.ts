import { pageBasis } from '../../composer/compose'
import { listPersonas } from '../../mocks/personas'
import { AUDIENCE_HOTELS, describeAudience } from '../../personalization/audience'
import { reasonText } from '../../personalization/intent'
import { readRequestContext } from '../../personalization/request-context'

// Demo-only, for the audience panel: the profile this request resolves to (a
// mock or custom profile, never a real visitor), what it says about the
// visitor, the decision the page is built on, and what this very request
// carries. Pass the page's query (utm_*, click ids) as this request's query.
export default defineEventHandler((event) => {
  if (!useRuntimeConfig(event).public.personaSwitcher) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  setHeader(event, 'cache-control', 'private, no-store')
  const persona = personaForEvent(event)
  // What the page is really built from, after pageBasis's fallbacks.
  const { input, intent } = pageBasis(structuredClone(persona.input))
  const { persona: _, ...query } = getQuery(event)
  return {
    current: persona.id,
    personas: listPersonas(),
    hotels: AUDIENCE_HOTELS,
    profile: input,
    audience: describeAudience(input),
    intent: { segment: intent.segment, hotelId: intent.hotelId, tiers: intent.tiers, reasons: intent.reasons.map(r => reasonText(r, 'en-GB')) },
    request: readRequestContext({ headers: getRequestHeaders(event), query })
  }
})
