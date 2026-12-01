import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPersona } from '../../server/mocks/personas'

// The demo endpoints rely on Nitro auto-imports; stand them in so the real
// handlers run without a server.
function stubNitro(personaSwitcher: boolean) {
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('createError', (e: { statusCode: number, statusMessage: string }) => Object.assign(new Error(e.statusMessage), e))
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { personaSwitcher } }))
  vi.stubGlobal('personaForEvent', () => getPersona('family-de'))
}

type Handler = (event: unknown) => unknown
const handlers: Record<string, () => Promise<{ default: Handler }>> = {
  'GET /api/dev/audience': () => import('../../server/api/dev/audience.get'),
  'POST /api/dev/audience': () => import('../../server/api/dev/audience.post'),
  'GET /api/dev/page': () => import('../../server/api/dev/page.get')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('demo endpoints with the persona switcher off', () => {
  it.each(Object.keys(handlers))('%s answers 404, as if it did not exist', async (route) => {
    stubNitro(false)
    const { default: handler } = await handlers[route]!()
    await expect(async () => handler({})).rejects.toMatchObject({ statusCode: 404 })
  })

  it('serve the page when the switcher is on', async () => {
    stubNitro(true)
    const { default: handler } = await handlers['GET /api/dev/page']!()
    expect(await handler({})).toMatchObject({ persona: 'family-de' })
  })
})
