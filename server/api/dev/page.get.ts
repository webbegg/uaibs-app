import { PERSONA_SURFACES } from '../../a2ui/fixtures'

// Demo-only: the hand-written A2UI page for the current persona.
export default defineEventHandler((event) => {
  if (!useRuntimeConfig(event).public.personaSwitcher) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const persona = personaForEvent(event)
  return { persona: persona.id, messages: PERSONA_SURFACES[persona.id]().messages }
})
