import { describe, expect, it } from 'vitest'
import { importsIn } from './imports'
import { problemsOf } from './rules'

const PACKAGES = [
  'apps/api', 'apps/portal',
  'packages/actions', 'packages/a2ui-catalog', 'packages/api-client', 'packages/architecture',
  'packages/contexts/guests', 'packages/contexts/inventory', 'packages/contexts/storefront',
  'packages/nuxt/layer-a2ui', 'packages/nuxt/layer-dev', 'packages/nuxt/layer-storefront', 'packages/nuxt/layer-ui', 'packages/nuxt/layer-webmcp',
  'tooling'
]
const check = (file: string, spec: string) => problemsOf(file, spec, PACKAGES)

describe('dependency rules', () => {
  it('a context may import the packages listed for it, and its own files', () => {
    expect(check('packages/contexts/guests/src/intent.ts', '@uai/inventory')).toEqual([])
    expect(check('packages/contexts/guests/src/personalization/intent.ts', '../profile/schema')).toEqual([])
  })

  it('refuses a context importing against the direction, or a framework', () => {
    expect(check('packages/contexts/inventory/src/tools.ts', '@uai/guests')).toHaveLength(1)
    expect(check('packages/contexts/inventory/src/tools.ts', 'h3')).toHaveLength(1)
    expect(check('packages/contexts/inventory/src/tools.ts', 'vue/server-renderer')).toHaveLength(1)
    expect(check('packages/contexts/inventory/src/tools.ts', '@nuxt/kit')).toHaveLength(1)
    // An app alias means the code assumes an app around it.
    expect(check('packages/contexts/storefront/src/x.ts', '~/composables/x')).toHaveLength(1)
    expect(check('packages/actions/src/x.ts', '@/utils')).toHaveLength(1)
  })

  it('refuses reaching into another package by a relative path, as an IDE auto-import would', () => {
    expect(check('packages/contexts/inventory/src/planted.ts', '../../guests/src/index')).not.toEqual([])
    expect(check('packages/contexts/inventory/src/planted.ts', '../../storefront/src/composer/compose')).not.toEqual([])
    expect(check('apps/portal/test/unit/x.test.ts', '../../../api/server/utils/persona')).not.toEqual([])
  })

  it('refuses reaching into a package\'s files through its name', () => {
    expect(check('apps/api/server/api/a2ui/page.get.ts', '@uai/storefront/src/composer/compose')).not.toEqual([])
    expect(check('apps/api/server/api/a2ui/page.get.ts', '@uai/storefront/page-data')).toEqual([])
  })

  it('keeps layers off the app aliases, and generic layers off hotel code', () => {
    expect(check('packages/nuxt/layer-storefront/app/pages/index.vue', '~/a2ui')).not.toEqual([])
    expect(check('packages/nuxt/layer-a2ui/app/a2ui/index.ts', '@uai/storefront/page-data')).not.toEqual([])
    expect(check('packages/nuxt/layer-storefront/app/pages/index.vue', '@uai/storefront/page-data')).toEqual([])
  })
})

describe('import scanner', () => {
  it('reads static, type-only, re-export, dynamic and require imports', () => {
    const text = [
      'import { a } from \'one\'',
      'import type { B } from "two"',
      'export * from \'./three\'',
      'const m = await import(\'four\')',
      'const h = require(\'five\')',
      'import \'six\''
    ].join('\n')
    expect(importsIn(text)).toEqual(['one', 'two', './three', 'four', 'five', 'six'])
  })
})
