import { fileURLToPath } from 'node:url'

// The guest-facing property page and booking handoff. Import its code as
// `#storefront-ui/a2ui-hotel/...`, `#storefront-ui/a2ui-page/...`.
export default defineNuxtConfig({
  alias: {
    '#storefront-ui': fileURLToPath(new URL('./app', import.meta.url))
  },

  // `/` is server-rendered per request (the standard page for this visitor,
  // then the composed page streams in); the booking flow runs client-only.
  routeRules: {
    '/booking': { ssr: false },
    '/booking/**': { ssr: false }
  }
})
