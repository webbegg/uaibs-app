// The dependency rules of the workspace (research A§3), as one function from
// (file, import specifier) to the problems it breaks. architecture.test.ts
// runs it on every import of the real workspace; rules.test.ts pins each rule
// on made-up imports.

/** Workspace packages a plain package may import; anything not listed is refused. */
export const ALLOWED: Record<string, string[]> = {
  'packages/actions': [],
  'packages/a2ui-catalog': [],
  'packages/contexts/inventory': [],
  'packages/contexts/guests': ['@uai/inventory'],
  'packages/contexts/storefront': ['@uai/inventory', '@uai/guests', '@uai/actions', '@uai/a2ui-catalog'],
  'packages/api-client': ['@uai/guests']
}

/** Frameworks a plain package never imports: business code runs in the api, the portal and later a mobile app. */
const FRAMEWORK = /^((nuxt|#app|#imports|#build|h3|nitropack|nitro|vue|vue-router|@nuxt\/[^/]+|@vue\/[^/]+)(\/.*)?|[~@]\/.*)$/

/** Generic layers know no hotel: they import nothing of the storefront. */
export const GENERIC_LAYERS = ['packages/nuxt/layer-ui', 'packages/nuxt/layer-a2ui', 'packages/nuxt/layer-webmcp']
const HOTEL = /^(@uai\/storefront|@uai\/a2ui-catalog|@uai\/guests|@uai\/inventory|#storefront-ui|#dev-ui)(\/.*)?$/

/** The workspace package that owns a workspace-relative path: the longest matching package dir. */
export function packageOf(path: string, packages: string[]): string | undefined {
  return packages.filter(dir => path === dir || path.startsWith(`${dir}/`)).sort((a, b) => b.length - a.length)[0]
}

/** A relative specifier resolved against its file, as a workspace-relative path (no extension guessing). */
export function resolveRelative(file: string, spec: string): string {
  const parts = file.split('/').slice(0, -1)
  for (const part of spec.split('/')) {
    if (part === '..') parts.pop()
    else if (part !== '.' && part !== '') parts.push(part)
  }
  return parts.join('/')
}

/** What the import `spec` in `file` breaks, given the workspace's package dirs. */
export function problemsOf(file: string, spec: string, packages: string[]): string[] {
  const problems: string[] = []
  const owner = packageOf(file, packages)
  const at = `${file}: imports ${spec}`

  if (spec.startsWith('.')) {
    const target = packageOf(resolveRelative(file, spec), packages)
    if (target !== owner) problems.push(`${at} (reaches into ${target ?? 'outside the workspace packages'} by a relative path; import its package)`)
  }
  if (/^@uai\/[^/]+\/src(\/|$)/.test(spec)) problems.push(`${at} (reaches into a package's files; import its exports)`)

  const allowed = owner ? ALLOWED[owner] : undefined
  if (allowed) {
    const pkg = spec.match(/^(@uai\/[^/]+)/)?.[1]
    // @uai/tooling is dev configuration (lint, tsconfig), allowed everywhere.
    if (pkg && pkg !== '@uai/tooling' && !allowed.includes(pkg)) problems.push(`${at} (not a dependency this package may have)`)
    if (FRAMEWORK.test(spec)) problems.push(`${at} (a framework; business packages import none)`)
  }
  if (owner?.startsWith('packages/nuxt/') && /^[~@]\//.test(spec)) problems.push(`${at} (~/ and @/ point at the consuming app; use a layer alias)`)
  if (owner && GENERIC_LAYERS.includes(owner) && HOTEL.test(spec)) problems.push(`${at} (a generic layer knows no hotel)`)
  return problems
}
