// The dependency rules of the workspace (research A§3), checked on every
// import in the source: a violation fails `pnpm test`, not only a review.
import { describe, expect, it } from 'vitest'
import { importsOf, sourceFiles, WORKSPACE } from './imports'

/** Workspace packages a plain package may import; anything not listed is refused. */
const ALLOWED: Record<string, string[]> = {
  'packages/actions': [],
  'packages/a2ui-catalog': [],
  'packages/contexts/inventory': [],
  'packages/contexts/guests': ['@uai/inventory'],
  'packages/contexts/storefront': ['@uai/inventory', '@uai/guests', '@uai/actions', '@uai/a2ui-catalog'],
  'packages/api-client': ['@uai/guests']
}

/** Frameworks a plain package never imports: business code runs in the api, the portal and later a mobile app. */
const FRAMEWORK = /^(nuxt|nuxt\/.*|#app|#imports|#build.*|h3|nitropack|nitropack\/.*|vue|vue-router|@nuxt\/.*|@vue\/.*|~\/.*|@\/.*)$/

/** Generic layers know no hotel: they import nothing of the storefront. */
const GENERIC_LAYERS = ['packages/nuxt/layer-ui', 'packages/nuxt/layer-a2ui', 'packages/nuxt/layer-webmcp']
const HOTEL = /^(@uai\/storefront|@uai\/a2ui-catalog|@uai\/guests|@uai\/inventory|#storefront-ui|#dev-ui)(\/.*)?$/

const workspaceImport = (spec: string) => spec.match(/^(@uai\/[^/]+)/)?.[1]

describe('architecture', () => {
  it.each(Object.entries(ALLOWED))('%s imports only the workspace packages it may, and no framework', (dir, allowed) => {
    const problems: string[] = []
    for (const file of sourceFiles(dir)) {
      for (const spec of importsOf(file)) {
        const pkg = workspaceImport(spec)
        if (pkg && !allowed.includes(pkg)) problems.push(`${file}: imports ${spec}`)
        if (FRAMEWORK.test(spec)) problems.push(`${file}: imports the framework ${spec}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('no code reaches into another package\'s files: only its exports', () => {
    const problems = sourceFiles('.').flatMap(file => importsOf(file)
      .filter(spec => /^@uai\/[^/]+\/src\//.test(spec) || /(\.\.\/)+(packages|apps)\//.test(spec))
      .map(spec => `${file}: imports ${spec}`))
    expect(problems).toEqual([])
  })

  it('Nuxt layers never import through ~/ or @/ (they point at the consuming app)', () => {
    const problems = sourceFiles('packages/nuxt').flatMap(file => importsOf(file)
      .filter(spec => /^[~@]\//.test(spec))
      .map(spec => `${file}: imports ${spec}`))
    expect(problems).toEqual([])
  })

  it.each(GENERIC_LAYERS)('%s knows no hotel', (dir) => {
    const problems = sourceFiles(dir).flatMap(file => importsOf(file)
      .filter(spec => HOTEL.test(spec))
      .map(spec => `${file}: imports ${spec}`))
    expect(problems).toEqual([])
  })

  it('the portal holds no business rules: its server only forwards /api', () => {
    const server = sourceFiles('apps/portal/server')
    expect(server).toEqual(['apps/portal/server/routes/api/[...path].ts'])
  })

  it('scans the real workspace', () => {
    // Guards the scanner itself: an empty scan would make every rule pass.
    expect(sourceFiles('packages/contexts/storefront').length).toBeGreaterThan(20)
    expect(importsOf('packages/contexts/storefront/src/composer/compose.ts')).toContain('@uai/a2ui-catalog')
    expect(WORKSPACE).toMatch(/uaibs-app$/)
  })
})
