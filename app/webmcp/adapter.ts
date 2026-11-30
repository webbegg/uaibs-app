// WebMCP adapter: the only module that touches the browser's model context,
// because the API still changes often (research §11). It registers tools for
// the visitor's own browser agent, and unregisters them with an AbortSignal.
//
// Shape used (Chrome origin trial, 2026-11): `document.modelContext`
// (`navigator.modelContext` was removed in Chrome 152, kept as a fallback for
// older builds), `registerTool(tool, { signal })` returning a Promise, and
// the `toolactivated` event.

/** A tool as the server describes it (GET /api/a2ui/tools), or one the page adds. */
export interface ToolSpec {
  /** The action name (camelCase); the tool is registered in snake case. */
  name: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: { readOnlyHint: boolean, consequentialHint: boolean, untrustedContentHint: boolean }
}

export interface ModelContextTool {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: ToolSpec['annotations']
  execute: (input: Record<string, unknown>) => Promise<unknown>
}

export interface ModelContext {
  registerTool: (tool: ModelContextTool, options?: { signal?: AbortSignal }) => unknown
  addEventListener?: (type: 'toolactivated', listener: () => void, options?: { signal?: AbortSignal }) => void
}

interface Host {
  document?: { modelContext?: ModelContext }
  navigator?: { modelContext?: ModelContext }
}

/** The browser's model context, if it has one. */
export function modelContextOf(host: Host = globalThis as Host): ModelContext | undefined {
  return host.document?.modelContext ?? host.navigator?.modelContext
}

export const toolName = (action: string) => action.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`)

const toolTitle = (action: string) => {
  const words = action.replace(/[A-Z]/g, c => ` ${c.toLowerCase()}`)
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export interface RegisterOptions {
  /** Runs the action for the agent and returns its output. */
  run: (action: string, input: Record<string, unknown>) => Promise<unknown>
  /** Aborting it unregisters every tool. */
  signal: AbortSignal
  /** An agent started (true) or finished (false) using the page. */
  onActivity?: (active: boolean) => void
}

export async function registerTools(mc: ModelContext, specs: ToolSpec[], { run, signal, onActivity }: RegisterOptions): Promise<void> {
  try {
    mc.addEventListener?.('toolactivated', () => onActivity?.(true), { signal })
  } catch (err) {
    // Only the indicator depends on it: the tools are registered anyway.
    console.warn('[webmcp] toolactivated is not available', err)
  }
  await Promise.all(specs.map(spec => mc.registerTool({
    name: toolName(spec.name),
    title: toolTitle(spec.name),
    description: spec.description,
    inputSchema: spec.inputSchema,
    annotations: spec.annotations,
    execute: async (input) => {
      onActivity?.(true)
      try {
        return await run(spec.name, input ?? {})
      } finally {
        onActivity?.(false)
      }
    }
  }, { signal })))
}
