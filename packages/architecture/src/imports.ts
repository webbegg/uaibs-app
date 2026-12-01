// Reads the import specifiers of the workspace's source files (TypeScript and
// Vue), without a parser: static imports and re-exports, `import type`, and
// dynamic `import('...')`.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const WORKSPACE = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '')

const SKIP = new Set(['node_modules', '.nuxt', '.nitro', '.output', '.data', 'dist', '.cache'])
const SOURCE = /\.(ts|mts|vue)$/

/** Source files under `dir` (relative to the workspace root), as workspace-relative paths. */
export function sourceFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (abs: string) => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue
      const path = join(abs, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (SOURCE.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(relative(WORKSPACE, path))
    }
  }
  walk(join(WORKSPACE, dir))
  return out.sort()
}

const IMPORT = /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g

/** The specifiers `file` (workspace-relative) imports. */
export function importsOf(file: string): string[] {
  const text = readFileSync(join(WORKSPACE, file), 'utf8')
  return [...text.matchAll(IMPORT)].map(m => (m[1] ?? m[2])!)
}
