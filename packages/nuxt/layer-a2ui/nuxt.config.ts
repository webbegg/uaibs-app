import { fileURLToPath } from 'node:url'

// The A2UI renderer: import it as `#a2ui` (`#a2ui`, `#a2ui/catalog/basic`...).
export default defineNuxtConfig({
  alias: {
    '#a2ui': fileURLToPath(new URL('./app/a2ui', import.meta.url))
  },

  vite: {
    optimizeDeps: {
      // Found at runtime otherwise, which forces a page reload in dev.
      include: ['@a2ui/web_core/v1_0', 'zod3']
    }
  }
})
