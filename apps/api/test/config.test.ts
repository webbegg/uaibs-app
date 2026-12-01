import { describe, expect, it, vi } from 'vitest'

vi.stubGlobal('defineNitroConfig', (config: unknown) => config)
const { default: config } = await import('../nitro.config') as { default: { runtimeConfig: { public: { personaSwitcher: boolean }, composerRateLimit: { trustProxy: boolean } } } }

describe('api defaults', () => {
  it('keeps the demo endpoints off unless turned on, however it was built', () => {
    // Fail closed: `nitro build` does not set NODE_ENV, so no default may depend on it.
    expect(config.runtimeConfig.public.personaSwitcher).toBe(false)
  })

  it('trusts the portal\'s X-Forwarded-For: the portal sets it to the visitor\'s address', () => {
    expect(config.runtimeConfig.composerRateLimit.trustProxy).toBe(true)
  })
})
