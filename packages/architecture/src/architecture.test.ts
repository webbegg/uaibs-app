// The dependency rules of the workspace (research A§3, see rules.ts), checked
// on every import of the real source: a violation fails `pnpm test`, not only
// a review.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { importsOf, sourceFiles, WORKSPACE, workspacePackages } from './imports'
import { ALLOWED, GENERIC_LAYERS, problemsOf } from './rules'

const PACKAGES = workspacePackages()

describe('architecture', () => {
  it('every import in the workspace keeps the dependency rules', () => {
    const problems = PACKAGES.flatMap(dir => sourceFiles(dir))
      .flatMap(file => importsOf(file).flatMap(spec => problemsOf(file, spec, PACKAGES)))
    expect(problems).toEqual([])
  })

  it('the portal holds no business rules: its server only forwards /api', () => {
    expect(sourceFiles('apps/portal/server')).toEqual(['apps/portal/server/routes/api/[...path].ts'])
  })

  it('scans the real workspace', () => {
    // Guards the scanner itself: an empty scan would make every rule pass.
    const root = JSON.parse(readFileSync(join(WORKSPACE, 'package.json'), 'utf8')) as { name: string }
    expect(root.name).toBe('uai')
    for (const dir of [...Object.keys(ALLOWED), ...GENERIC_LAYERS, 'apps/api', 'apps/portal']) expect(PACKAGES).toContain(dir)
    expect(sourceFiles('packages/contexts/storefront').length).toBeGreaterThan(20)
    expect(importsOf('packages/contexts/storefront/src/composer/compose.ts')).toContain('@uai/a2ui-catalog')
  })
})
