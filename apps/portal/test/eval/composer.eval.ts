// Golden-set eval (T8): the live composer model writes the page for each demo
// persona. Each page must come from the model with at most one retry, pass
// the guardrails and be in the visitor's language. Run: `pnpm eval`.
import { describe, expect, it } from 'vitest'
import { composePage } from '../../server/composer/compose'
import { evaluatePage } from '../../server/composer/evaluate'
import { composerModel } from '../../server/composer/model'
import { listPersonas, getPersona, type PersonaId } from '../../server/mocks/personas'

const model = composerModel({ anthropicApiKey: process.env.NUXT_ANTHROPIC_API_KEY, composerModel: process.env.NUXT_COMPOSER_MODEL })
if (!model) throw new Error('pnpm eval needs ANTHROPIC_API_KEY (or NUXT_ANTHROPIC_API_KEY) in the environment')

describe('composer golden set', () => {
  it.each(listPersonas().map(p => p.id as PersonaId))('%s', async (persona) => {
    const result = await composePage({ input: structuredClone(getPersona(persona).input), model })
    const score = evaluatePage(result)
    console.info(`[eval] ${persona}: ${score.pass ? 'pass' : 'FAIL'} · attempts ${score.attempts} · language ${score.language ?? '?'}`)
    for (const [i, attempt] of result.attempts.entries()) {
      for (const problem of attempt.problems) console.info(`[eval]   attempt ${i + 1}: ${problem}`)
    }
    expect(score.failures).toEqual([])
  })
})
