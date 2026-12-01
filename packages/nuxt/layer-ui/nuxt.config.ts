import { fileURLToPath } from 'node:url'

// Nuxt UI and the theme. `css` is resolved from this file so it also works
// when an app extends the layer. Import its code as `#layer-ui/components/...`.
export default defineNuxtConfig({
  modules: ['@nuxt/ui'],

  css: [fileURLToPath(new URL('./app/assets/css/main.css', import.meta.url))],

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

  alias: {
    '#layer-ui': fileURLToPath(new URL('./app', import.meta.url))
  }
})
