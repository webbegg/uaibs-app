// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui'
  ],

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  ui: {
    // Light only: no colour-mode module, so no `dark` class is ever set.
    colorMode: false,
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  runtimeConfig: {
    // Server only, set at runtime (NUXT_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY),
    // never at build time, so the key is not written into the build output.
    // Without a key the composer serves the standard page.
    anthropicApiKey: '',
    composerModel: 'claude-haiku-5-5',
    // Composed pages by brief (see server/composer/page-cache.ts).
    composerCache: { ttlMs: 60 * 60_000 },
    // Compositions (cache misses) per client IP and overall, per window. A
    // composition is up to 4 model calls. Beyond it: the standard page.
    composerRateLimit: { perClient: 10, global: 120, windowMs: 10 * 60_000, trustProxy: false },
    // With several server instances, set NUXT_COMPOSER_SHARED_STORE=true and
    // mount a shared Nitro storage at `composer` (e.g. Redis): the page cache
    // and the rate limit then count across instances. Off: in memory. The
    // mount must expire keys (Redis does; Nitro's memory driver does not).
    composerSharedStore: false,
    public: {
      // Demo persona switcher (mock visitor profiles). On in dev; set
      // NUXT_PUBLIC_PERSONA_SWITCHER=true to show it in a deployed demo.
      personaSwitcher: process.env.NODE_ENV !== 'production'
    }
  },

  // `/` is server-rendered per request (the standard page for this visitor,
  // then the composed page streams in); the booking flow runs client-only.
  routeRules: {
    // WebMCP: only this origin may register tools for the visitor's agent.
    '/**': { headers: { 'Permissions-Policy': 'tools=(self)' } },
    '/booking': { ssr: false },
    '/booking/**': { ssr: false }
  },

  compatibilityDate: '2026-06-30',

  vite: {
    optimizeDeps: {
      // Found at runtime otherwise, which forces a page reload in dev.
      include: ['@a2ui/web_core/v1_0', 'zod3']
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  }
})
