import { PERSONA_SURFACES, standardPageFor } from '@uai/storefront'

// Demo-only: the hand-written A2UI page for the current persona (a custom
// profile has none, so it gets its standard page).
export default defineEventHandler((event) => {
  if (!useRuntimeConfig(event).public.personaSwitcher) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const persona = personaForEvent(event)
  const messages = persona.id === 'custom' ? standardPageFor(persona.input).messages : PERSONA_SURFACES[persona.id]().messages
  return { persona: persona.id, messages }
})
