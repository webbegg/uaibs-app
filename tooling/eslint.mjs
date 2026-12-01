// Lint rules for the workspace, with the same base and stylistic choices as
// the Nuxt apps (see apps/portal/nuxt.config.ts `eslint`).
import { createConfigForNuxt } from '@nuxt/eslint-config/flat'
import nuxtUI from '@nuxt/ui/eslint'

const features = {
  standalone: true,
  stylistic: { commaDangle: 'never', braceStyle: '1tbs' }
}

/** A plain TypeScript package. */
export const packageConfig = () => createConfigForNuxt({ features })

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
  .append({ ignores: ['.nuxt/', '.output/'] })
