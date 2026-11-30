import { z } from 'zod'
import { isPersonaId } from '../../mocks/personas'
import { CUSTOM_PERSONA, PROFILE_COOKIE, encodeProfile } from '../../personalization/custom-profile'
import { personalizationInputSchema } from '../../../shared/profile/schema'

const bodySchema = z.union([
  z.object({ persona: z.string() }),
  z.object({ profile: personalizationInputSchema })
])

// Demo-only: pick a predefined persona or save a custom profile for this
// browser. The page then composes for it (the panel reloads).
export default defineEventHandler(async (event) => {
  if (!useRuntimeConfig(event).public.personaSwitcher) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const body = bodySchema.safeParse(await readBody(event))
  if (!body.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid profile', data: { issues: body.error.issues.slice(0, 10).map(i => ({ path: i.path.join('.'), message: i.message })) } })
  }
  const cookie = { path: '/', sameSite: 'lax' as const }
  if ('persona' in body.data) {
    if (!isPersonaId(body.data.persona)) throw createError({ statusCode: 400, statusMessage: 'Unknown persona' })
    setCookie(event, PERSONA_COOKIE, body.data.persona, { ...cookie, httpOnly: false })
    deleteCookie(event, PROFILE_COOKIE, cookie)
    return { current: body.data.persona }
  }
  const encoded = encodeProfile(body.data.profile)
  if (!encoded) throw createError({ statusCode: 413, statusMessage: 'Profile too large' })
  setCookie(event, PROFILE_COOKIE, encoded, { ...cookie, httpOnly: true })
  setCookie(event, PERSONA_COOKIE, CUSTOM_PERSONA, { ...cookie, httpOnly: false })
  return { current: CUSTOM_PERSONA }
})
