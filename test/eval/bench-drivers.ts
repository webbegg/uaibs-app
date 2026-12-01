// Who runs the model loop in the agent benchmark: the Claude API (an API key),
// or the local Claude Code login (the developer's own plan, no key) through the
// Claude Agent SDK. Both get the same tools (AI SDK tools), prompt and turn cap.
import { createSdkMcpServer, query, tool as sdkTool, type Query, type SdkMcpToolDefinition } from '@anthropic-ai/claude-agent-sdk'
import { createAnthropic } from '@ai-sdk/anthropic'
import { asSchema, generateText, stepCountIs, type ToolSet } from 'ai'
import { z } from 'zod'

export type DriverChoice = { kind: 'api', key: string } | { kind: 'claude-code' }

/** BENCH_DRIVER, or the API when there is a key and Claude Code when there is not. */
export function pickDriver(env: Record<string, string | undefined>): DriverChoice {
  const key = env.NUXT_ANTHROPIC_API_KEY || env.ANTHROPIC_API_KEY
  const wanted = env.BENCH_DRIVER || (key ? 'api' : 'claude-code')
  if (wanted === 'claude-code') return { kind: 'claude-code' }
  if (wanted !== 'api') throw new Error(`BENCH_DRIVER must be "api" or "claude-code", got "${wanted}"`)
  if (!key) throw new Error('BENCH_DRIVER=api needs ANTHROPIC_API_KEY (or NUXT_ANTHROPIC_API_KEY)')
  return { kind: 'api', key }
}

export interface DriverRun {
  /** The task. */
  prompt: string
  tools: ToolSet
  maxSteps: number
  /** True once the task is done: the loop stops there. */
  isDone: () => boolean
  signal: AbortSignal
}
export interface DriverUsage { toolCalls: number, inputTokens: number, outputTokens: number }
export interface AgentDriver {
  /** Shown in the report. */
  label: string
  run: (run: DriverRun) => Promise<DriverUsage>
}

/** The same short system prompt for both drivers (Claude Code's own is replaced). */
export const SYSTEM = 'You are a browser agent acting for a visitor. Use only the tools you have to do the task, then stop.'

export function apiDriver(key: string, model: string): AgentDriver {
  const anthropic = createAnthropic({ apiKey: key })
  return {
    label: `${model} (API)`,
    async run({ prompt, tools, maxSteps, isDone, signal }) {
      const result = await generateText({
        model: anthropic(model),
        system: SYSTEM,
        prompt,
        tools,
        stopWhen: [stepCountIs(maxSteps), () => isDone()],
        maxRetries: 2,
        abortSignal: signal
      })
      return {
        toolCalls: result.steps.reduce((n, s) => n + s.toolCalls.length, 0),
        inputTokens: result.totalUsage.inputTokens ?? 0,
        outputTokens: result.totalUsage.outputTokens ?? 0
      }
    }
  }
}

interface ApiUsage { input_tokens: number, output_tokens: number, cache_read_input_tokens?: number | null, cache_creation_input_tokens?: number | null }
/** The fields of the Agent SDK's stream messages the benchmark reads. */
export interface StreamMessage {
  type: string
  subtype?: string
  /** system/init: who pays for the session. */
  apiKeySource?: string
  /** assistant: why the model call failed (login, rate limit...). */
  error?: string
  message?: { content?: Array<{ type: string, id?: string, name?: string }> }
  is_error?: boolean
  result?: string
  errors?: string[]
  usage?: ApiUsage
}

// 'none' is the plan login (OAuth); anything else bills a key or a console org.
const PLAN_SOURCES = new Set(['none', 'oauth'])

/** Why the session failed, if this message says it did. Running out of turns is not a failure here. */
export function sessionError(m: StreamMessage): string | undefined {
  if (m.type === 'system' && m.subtype === 'init' && m.apiKeySource && !PLAN_SOURCES.has(m.apiKeySource)) {
    return `Claude Code would bill ${m.apiKeySource}, not your plan: sign in with \`claude\` and your plan`
  }
  if (m.type === 'assistant' && m.error) return `Claude Code: ${m.error}`
  if (m.type === 'result' && m.is_error && m.subtype !== 'error_max_turns') {
    return `Claude Code: ${m.subtype}: ${m.subtype === 'success' ? m.result : (m.errors ?? []).join('; ')}`
  }
  return undefined
}

/**
 * Tool calls and tokens of a Claude Code session. Streamed frames carry one
 * content block and partial usage each, so tokens come from the result (main
 * loop only, like the API driver), input including cached tokens. A tool call
 * counts once per tool_use id, also when its input failed validation.
 */
export function tally(messages: StreamMessage[], server: string): DriverUsage {
  const calls = new Set<string>()
  let usage: ApiUsage | undefined
  for (const m of messages) {
    if (m.type === 'result') usage = m.usage
    if (m.type !== 'assistant') continue
    for (const block of m.message?.content ?? []) {
      if (block.type === 'tool_use' && block.id && block.name?.startsWith(`mcp__${server}__`)) calls.add(block.id)
    }
  }
  return {
    toolCalls: calls.size,
    inputTokens: usage ? usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) : 0,
    outputTokens: usage?.output_tokens ?? 0
  }
}

/**
 * Claude Code's environment: the login only. API keys, auth tokens, proxies
 * and cloud backends are removed, so the run never bills anything but the plan.
 */
export function planEnv(env: Record<string, string | undefined>): Record<string, string> {
  const paid = (name: string) => /^(NUXT_)?ANTHROPIC_(\w+_)?API_KEY$/.test(name)
    || ['ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL'].includes(name)
    || name.startsWith('CLAUDE_CODE_USE_')
  const kept = Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined && !paid(e[0]))
  return { ...Object.fromEntries(kept), CLAUDE_AGENT_SDK_CLIENT_APP: 'uaibs-app-agent-benchmark/1' }
}

/** The AI SDK tools as in-process MCP tools. */
export function toMcpTools(tools: ToolSet): SdkMcpToolDefinition[] {
  return Object.entries(tools).map(([name, t]) => {
    const schema = asSchema(t.inputSchema).jsonSchema
    if (typeof (schema as PromiseLike<unknown>).then === 'function') throw new Error(`${name}: async input schemas are not supported`)
    const zod = z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0])
    if (!(zod instanceof z.ZodObject)) throw new Error(`${name}: the input schema must be an object`)
    if (typeof t.description === 'function' || !t.execute) throw new Error(`${name}: needs a fixed description and an execute function`)
    const execute = t.execute
    return sdkTool(name, t.description ?? '', zod.shape, async (input) => {
      const output: unknown = await execute(input, { toolCallId: name, messages: [], context: undefined })
      return { content: [{ type: 'text' as const, text: typeof output === 'string' ? output : JSON.stringify(output) }] }
    })
  })
}

const SERVER = 'bench'

/**
 * The local Claude Code login, through the Claude Agent SDK: Claude Code's own
 * tools, settings, hooks and MCP servers are all off, so the model sees only
 * the benchmark's tools and system prompt, and anything else is denied
 * (`dontAsk`). It runs on the plan only (`planEnv`, checked at init).
 *
 * The session runs to its own end: it cannot stop as soon as the task is done
 * (`isDone`), because an interrupted session reports no usable usage. So it
 * counts the model's short closing turn, which the API driver skips.
 */
export function claudeCodeDriver(model: string): AgentDriver {
  return {
    label: `${model} (Claude Code login)`,
    async run({ prompt, tools, maxSteps, signal }) {
      const abort = new AbortController()
      const stop = () => abort.abort()
      signal.addEventListener('abort', stop, { once: true })
      const server = createSdkMcpServer({ name: SERVER, alwaysLoad: true, tools: toMcpTools(tools) })
      const messages: StreamMessage[] = []
      let session: Query | undefined
      try {
        session = query({
          prompt,
          options: {
            model,
            systemPrompt: SYSTEM,
            tools: [],
            mcpServers: { [SERVER]: server },
            strictMcpConfig: true,
            allowedTools: [`mcp__${SERVER}__*`],
            permissionMode: 'dontAsk',
            settingSources: [],
            persistSession: false,
            maxTurns: maxSteps,
            abortController: abort,
            env: planEnv(process.env)
          }
        })
        for await (const message of session) {
          const m = message as StreamMessage
          messages.push(m)
          const error = sessionError(m)
          if (error) throw new Error(error)
          if (m.type === 'result') break
        }
      } catch (err) {
        if (signal.aborted) throw new Error('Claude Code: the run timed out', { cause: err })
        throw err
      } finally {
        // Ends the Claude Code process and its MCP transports.
        signal.removeEventListener('abort', stop)
        session?.close()
      }
      if (signal.aborted) throw new Error('Claude Code: the run timed out')
      return tally(messages, SERVER)
    }
  }
}
