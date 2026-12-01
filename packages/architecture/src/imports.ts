// Reads the import specifiers of the workspace's source files without a
// parser: static imports and re-exports, `import type`, side-effect imports,
// dynamic `import('...')` and `require('...')`.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const WORKSPACE = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '')

const SKIP = new Set(['node_modules', '.nuxt', '.nitro', '.output', '.data', 'dist', '.cache', '.git', '.worktrees'])
const SOURCE = /\.(ts|mts|cts|tsx|js|mjs|cjs|jsx|vue)$/

/** Source files under `dir` (relative to the workspace root), as workspace-relative paths. */
export function sourceFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (abs: string) => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue
      const path = join(abs, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (SOURCE.test(entry.name) && !/\.d\.[cm]?ts$/.test(entry.name)) out.push(relative(WORKSPACE, path))
    }
  }
  walk(join(WORKSPACE, dir))
  return out.sort()
}

/** The workspace's package dirs: every dir with a package.json under apps/, packages/ and tooling/. */
export function workspacePackages(): string[] {
  const dirs = ['tooling']
  const collect = (dir: string) => {
    for (const entry of readdirSync(join(WORKSPACE, dir), { withFileTypes: true })) {
      if (!entry.isDirectory() || SKIP.has(entry.name)) continue
      const path = `${dir}/${entry.name}`
      if (existsSync(join(WORKSPACE, path, 'package.json'))) dirs.push(path)
      else collect(path)
    }
  }
  collect('apps')
  collect('packages')
  return dirs.sort()
}

const IMPORT = /(?:^|[\s;{}()])(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]|(?:import|require)\(\s*['"]([^'"]+)['"]\s*\)/g

/** The specifiers a source text imports, in order. */
export function importsIn(text: string): string[] {
  return [...text.matchAll(IMPORT)].map(m => (m[1] ?? m[2])!)
}

/** The specifiers `file` (workspace-relative) imports. */
export function importsOf(file: string): string[] {
  return importsIn(readFileSync(join(WORKSPACE, file), 'utf8'))
}
