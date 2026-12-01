// The lint rules of a plain TypeScript package: the same base and stylistic
// choices as the Nuxt apps (see apps/portal/nuxt.config.ts `eslint`), without
// the Nuxt-specific parts.
import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

export const packageConfig = () => createConfigForNuxt({
  features: {
    standalone: true,
    stylistic: { commaDangle: 'never', braceStyle: '1tbs' }
  }
})
