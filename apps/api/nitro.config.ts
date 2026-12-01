// The api: the only owner of state and business rules. The portal (and later
// the extranet and the mobile app) call it under /api; it renders no pages.
export default defineNitroConfig({
  srcDir: 'server',
  compatibilityDate: '2026-06-30',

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
    composerRateLimit: { perClient: 10, global: 120, windowMs: 10 * 60_000, trustProxy: false },
    public: {
      // Demo persona switcher (mock visitor profiles). On in dev; set
      // NUXT_PUBLIC_PERSONA_SWITCHER=true to turn it on in a deployed demo.
      // Must match the portal's setting. The build script sets
      // NODE_ENV=production (nitro build does not, unlike nuxt build), so a
      // built api has the demo endpoints off unless the variable turns them on.
      personaSwitcher: process.env.NODE_ENV !== 'production'
    }
  }
})
