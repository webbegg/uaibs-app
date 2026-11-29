import { listPersonas } from '../mocks/personas'

// Demo-only: the personas and which one this request resolves to.
// Returns labels only; the full profile never goes to the browser.
export default defineEventHandler((event) => {
  if (!useRuntimeConfig(event).public.personaSwitcher) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  return { current: personaForEvent(event).id, personas: listPersonas() }
})
