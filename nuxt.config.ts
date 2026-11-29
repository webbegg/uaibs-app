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
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  runtimeConfig: {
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
