// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  // First is the highest priority. The presentation lives in the layers
  // (packages/nuxt/*); this app only composes them.
  extends: [
    '@uai/layer-dev',
    '@uai/layer-storefront',
    '@uai/layer-webmcp',
    '@uai/layer-a2ui',
    '@uai/layer-ui'
  ],

  modules: ['@nuxt/eslint'],

  devtools: {
    enabled: true,
    // vite-plugin-inspect keeps every plugin's intermediate code and
    // sourcemaps per module, and its resolveId log only grows: a long dev
    // session ends up with GBs in it. Set to true for a session that needs it.
    viteInspect: false
  },

  runtimeConfig: {
    // Where the api (apps/api) listens; /api/** is forwarded there
    // (server/routes/api/[...path].ts). Set NUXT_API_URL at runtime.
    apiUrl: 'http://localhost:3001',
    // Whether a proxy you trust sits in front of the portal and appends the
    // visitor's address to X-Forwarded-For (NUXT_TRUST_PROXY). The portal
    // tells the api that address; see server/routes/api/[...path].ts.
    trustProxy: false,
    public: {
      // Demo persona switcher (mock visitor profiles). On in dev; set
      // NUXT_PUBLIC_PERSONA_SWITCHER=true to show it in a deployed demo. The
      // api has the same setting and must match.
      personaSwitcher: process.env.NODE_ENV !== 'production'
    }
  },

  routeRules: {
    // WebMCP: only this origin may register tools for the visitor's agent.
    '/**': { headers: { 'Permissions-Policy': 'tools=(self)' } }
  },

  compatibilityDate: '2026-06-30',

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  }
})
