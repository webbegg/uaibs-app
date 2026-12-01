// Who runs the model loop in the agent benchmark: the Claude API (an API key),
// or the local Claude Code login (the visitor's own plan, no key) through the
// Claude Agent SDK. Both get the same tools (AI SDK tools), prompt and turn cap.
import { createSdkMcpServer, query, tool as sdkTool, type SdkMcpToolDefinition } from '@anthropic-ai/claude-agent-sdk'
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
type UsageMessage = { type: 'assistant', message: { id: string, usage: ApiUsage } } | { type: string }

/**
 * Tokens over a Claude Code session. A model turn streams as several
 * messages with the same id and usage, so each id counts once. Input
 * includes cached tokens, as the API driver's input does.
 */
export function sumUsage(messages: UsageMessage[]): { inputTokens: number, outputTokens: number } {
  const turns = new Map<string, ApiUsage>()
  for (const m of messages) {
    if (m.type === 'assistant' && 'message' in m) turns.set(m.message.id, m.message.usage)
  }
  let inputTokens = 0
  let outputTokens = 0
  for (const u of turns.values()) {
    inputTokens += u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
    outputTokens += u.output_tokens
  }
  return { inputTokens, outputTokens }
}

/** The AI SDK tools as in-process MCP tools; `onCall` hears each call by name. */
export function toMcpTools(tools: ToolSet, onCall: (name: string) => void): SdkMcpToolDefinition[] {
  return Object.entries(tools).map(([name, t]) => {
    const schema = asSchema(t.inputSchema).jsonSchema
    if (typeof (schema as PromiseLike<unknown>).then === 'function') throw new Error(`${name}: async input schemas are not supported`)
    const zod = z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0])
    if (!(zod instanceof z.ZodObject)) throw new Error(`${name}: the input schema must be an object`)
    if (typeof t.description === 'function' || !t.execute) throw new Error(`${name}: needs a fixed description and an execute function`)
    const execute = t.execute
    return sdkTool(name, t.description ?? '', zod.shape, async (input) => {
      onCall(name)
      const output: unknown = await execute(input, { toolCallId: name, messages: [], context: undefined })
      return { content: [{ type: 'text' as const, text: typeof output === 'string' ? output : JSON.stringify(output) }] }
    })
  })
}

const SERVER = 'bench'

/**
 * The local Claude Code login, through the Claude Agent SDK: Claude Code's own
 * tools, settings, hooks and MCP servers are all off, so the model sees only
 * the benchmark's tools and system prompt. The API key is removed from the
 * CLI's environment, so it uses the plan and never bills the key.
 */
export function claudeCodeDriver(model: string): AgentDriver {
  return {
    label: `${model} (Claude Code login)`,
    async run({ prompt, tools, maxSteps, isDone, signal }) {
      let toolCalls = 0
      const abort = new AbortController()
      const stop = () => abort.abort()
      signal.addEventListener('abort', stop, { once: true })
      const server = createSdkMcpServer({
        name: SERVER,
        alwaysLoad: true,
        tools: toMcpTools(tools, () => toolCalls++)
      })
      const messages: UsageMessage[] = []
      try {
        const session = query({
          prompt,
          options: {
            model,
            systemPrompt: SYSTEM,
            tools: [],
            mcpServers: { [SERVER]: server },
            strictMcpConfig: true,
            allowedTools: [`mcp__${SERVER}__*`],
            settingSources: [],
            persistSession: false,
            maxTurns: maxSteps,
            abortController: abort,
            env: { ...process.env, ANTHROPIC_API_KEY: undefined, NUXT_ANTHROPIC_API_KEY: undefined, ANTHROPIC_AUTH_TOKEN: undefined, CLAUDE_AGENT_SDK_CLIENT_APP: 'uaibs-app-agent-benchmark/1' }
          }
        })
        for await (const message of session) {
          messages.push(message as UsageMessage)
          if (message.type === 'result') {
            if (message.subtype !== 'success' && message.subtype !== 'error_max_turns') throw new Error(`Claude Code: ${message.subtype}`)
            break
          }
          // Stop where the API driver stops: as soon as the task is done.
          if (isDone()) break
        }
      } finally {
        // Ends the Claude Code process, also when the run timed out (signal).
        signal.removeEventListener('abort', stop)
        abort.abort()
      }
      return { toolCalls, ...sumUsage(messages) }
    }
  }
}
