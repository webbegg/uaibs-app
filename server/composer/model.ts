import { createAnthropic } from '@ai-sdk/anthropic'
import type { LanguageModel } from 'ai'

let cached: { key: string, id: string, model: LanguageModel } | undefined

/** The composer model, or undefined without an API key (standard page). */
export function composerModel(config: { anthropicApiKey?: string, composerModel?: string }): LanguageModel | undefined {
  const key = config.anthropicApiKey || process.env.ANTHROPIC_API_KEY
  const id = config.composerModel || 'claude-haiku-5-5'
  if (!key) return undefined
  if (cached?.key !== key || cached.id !== id) cached = { key, id, model: createAnthropic({ apiKey: key })(id) }
  return cached.model
}
