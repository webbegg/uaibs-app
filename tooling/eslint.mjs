// Lint rules for the workspace, with the same base and stylistic choices as
// the Nuxt apps (see apps/portal/nuxt.config.ts `eslint`).
import { createConfigForNuxt } from '@nuxt/eslint-config/flat'
import nuxtUI from '@nuxt/ui/eslint'

const features = {
  standalone: true,
  stylistic: { commaDangle: 'never', braceStyle: '1tbs' }
}

// The same rules as packages/architecture, at edit time (the test is the gate).
const noFramework = {
  name: 'uai/no-framework',
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [{
        regex: '^(nuxt|nuxt/.*|#app|#imports|h3|nitropack(/.*)?|vue|vue-router|@nuxt/.*|@vue/.*)$',
        message: 'Business packages import no framework: they run in the api, the portal and a mobile app.'
      }, {
        regex: '^@uai/[^/]+/src/',
        message: 'Import a package through its exports, not its files.'
      }]
    }]
  }
}

const noAppAlias = {
  name: 'uai/no-app-alias',
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [{
        regex: '^[~@]/',
        message: 'In a layer, ~/ and @/ point at the consuming app: use a relative path or a layer alias (#a2ui, #webmcp, ...).'
      }, {
        regex: '^@uai/[^/]+/src/',
        message: 'Import a package through its exports, not its files.'
      }]
    }]
  }
}

/** A plain TypeScript package. */
export const packageConfig = () => createConfigForNuxt({ features }).append(noFramework)

/** A server app (apps/api): the package style, frameworks allowed. */
export const serverAppConfig = () => createConfigForNuxt({ features })
  .append({ ignores: ['.nitro/', '.output/'] })

/**
 * A Nuxt layer (packages/nuxt/*): the package rules plus Nuxt UI's Tailwind
 * class rules, as the apps get them from @nuxt/ui. `entryPoint` is the CSS
 * file that declares the theme (layer-ui's main.css).
 */
export const layerConfig = ({ entryPoint }) => createConfigForNuxt({ features })
  .append(...nuxtUI({
    rules: { 'no-unknown-classes': 'error', 'no-conflicting-classes': 'error', 'no-palette-colors': 'error' },
    colors: { primary: 'teal', secondary: 'blue', success: 'green', info: 'blue', warning: 'yellow', error: 'red', neutral: 'stone' },
    entryPoint
  }))
  .append(noAppAlias)
  .append({ ignores: ['.nuxt/', '.output/'] })
