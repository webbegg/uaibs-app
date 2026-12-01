import { fileURLToPath } from 'node:url'

// Demo only: the /dev pages, the audience panel, the scripted agent demo and
// the A2UI examples. Import its code as `#dev-ui/webmcp/demo-agent`,
// `#dev-ui/a2ui/examples/...`.
export default defineNuxtConfig({
  alias: {
    '#dev-ui': fileURLToPath(new URL('./app', import.meta.url))
  }
})
