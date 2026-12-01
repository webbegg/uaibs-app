import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

// The layers' aliases (packages/nuxt/*/nuxt.config.ts), for the project that
// runs without Nuxt. The `nuxt` project gets them from the layers.
const layerDir = (path: string) => fileURLToPath(new URL(`../../packages/nuxt/${path}`, import.meta.url))

export default defineConfig({
  test: {
    projects: [
      {
        // Pure TypeScript modules: no Nuxt runtime.
        resolve: {
          alias: {
            '#a2ui': layerDir('layer-a2ui/app/a2ui'),
            '#webmcp': layerDir('layer-webmcp/app/webmcp'),
            '#storefront-ui': layerDir('layer-storefront/app'),
            '#dev-ui': layerDir('layer-dev/app'),
            '#layer-ui': layerDir('layer-ui/app')
          }
        },
        test: {
          name: 'unit',
          include: ['test/unit/**/*.test.ts'],
          environment: 'node'
        }
      },
      await defineVitestProject({
        // Vue components and composables inside a Nuxt runtime.
        test: {
          name: 'nuxt',
          include: ['test/nuxt/**/*.test.ts'],
          environment: 'nuxt'
        }
      })
    ]
  }
})
