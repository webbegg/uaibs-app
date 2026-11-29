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
    public: {
      // Demo persona switcher (mock visitor profiles). On in dev; set
      // NUXT_PUBLIC_PERSONA_SWITCHER=true to show it in a deployed demo.
      personaSwitcher: process.env.NODE_ENV !== 'production'
    }
  },

  // Hybrid rendering: public pages are server-rendered (SEO, fast first paint);
  // the booking flow runs client-only.
  routeRules: {
    '/': { prerender: true },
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
