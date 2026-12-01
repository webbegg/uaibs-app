// The api: the only owner of state and business rules. The portal (and later
// the extranet and the mobile app) call it under /api; it renders no pages.
export default defineNitroConfig({
  srcDir: 'server',
  compatibilityDate: '2026-06-30',
  errorHandler: '~/error',

  runtimeConfig: {
    // Keep the NUXT_* environment names the site used before the api existed
    // (NUXT_ANTHROPIC_API_KEY, NUXT_PUBLIC_PERSONA_SWITCHER, ...); NITRO_* work too.
    nitro: { envPrefix: 'NUXT_' },
    // Server only, set at runtime (NUXT_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY),
    // never at build time, so the key is not written into the build output.
    // Without a key the composer serves the standard page.
    anthropicApiKey: '',
    composerModel: 'claude-haiku-5-5',
    // Composed pages by brief (see @uai/storefront, composer/page-cache.ts).
    composerCache: { ttlMs: 60 * 60_000 },
    // Compositions (cache misses) per client IP and overall, per window. A
    // composition is up to 4 model calls. Beyond it: the standard page.
    // trustProxy: the portal sets X-Forwarded-For to the visitor's address, so
    // the api takes it. The api must therefore be reachable only from the
    // portal (and later the other clients' backends), never from the internet.
    composerRateLimit: { perClient: 10, global: 120, windowMs: 10 * 60_000, trustProxy: true },
    public: {
      // Demo persona switcher (mock visitor profiles). Off unless
      // NUXT_PUBLIC_PERSONA_SWITCHER=true (the dev script sets it); must match
      // the portal's setting. Fail closed: no default depends on NODE_ENV,
      // which `nitro build` does not set.
      personaSwitcher: false
    }
  }
})
