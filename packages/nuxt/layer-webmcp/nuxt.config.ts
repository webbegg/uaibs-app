import { fileURLToPath } from 'node:url'

// The WebMCP adapter: import it as `#webmcp/adapter`.
export default defineNuxtConfig({
  alias: {
    '#webmcp': fileURLToPath(new URL('./app/webmcp', import.meta.url))
  }
})
