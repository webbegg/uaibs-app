import { describe, expect, it } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'
import { ExpressDecompiler } from '@a2ui/agent'
import { composePage } from '../../server/composer/compose'
import { copyItems } from '../../server/composer/guardrails'
import { modelPolicyCheck } from '../../server/composer/policy'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { getPersona } from '../../server/mocks/personas'
import { hotelCatalogApi } from '../../shared/a2ui/hotel-catalog'

type Message = { createSurface: { dataModel?: unknown, components: Array<Record<string, unknown>> } }

const reply = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: 'end_turn' },
  usage: { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 10, text: 10, reasoning: 0 } },
  warnings: []
})

const verdict = (flagged: Array<{ id: string, category: string, reason: string }>) => reply(JSON.stringify({ flagged }))

function familyPage(change?: (t: string) => string): string {
  const messages = structuredClone(PERSONA_SURFACES['family-de']().messages) as Message[]
  delete messages[0]!.createSurface.dataModel
  const text = new ExpressDecompiler(hotelCatalogApi as never, 'v1.0').decompile(messages as never)
  return `<a2ui>\n${change ? change(text) : text}\n</a2ui>`
}

const promptText = (call: MockLanguageModelV4['doGenerateCalls'][number]) =>
  call.prompt.map(m => typeof m.content === 'string' ? m.content : m.content.map(p => ('text' in p ? p.text : '')).join('')).join('\n')

const input = () => structuredClone(getPersona('family-de').input)

describe('copyItems', () => {
  it('lists the copy the model wrote, in page order', () => {
    const messages = PERSONA_SURFACES['family-de']().messages
    const items = copyItems(messages)
    expect(items[0]).toEqual({ id: 'hero.headline', text: 'Ein Sommer, an den sich die Kinder erinnern' })
    expect(items.map(i => i.id)).toContain('hero_cta_label.text')
    expect(items.every(i => i.text.length > 0)).toBe(true)
  })

  it('includes tab titles, so the policy check reads them too', () => {
    const messages = structuredClone(PERSONA_SURFACES['family-de']().messages) as Array<{ createSurface: { components: unknown[] } }>
    messages[0]!.createSurface.components.push({ id: 'more', component: 'Tabs', tabs: [{ title: 'Zimmer', child: 'a' }, { title: '', child: 'b' }, { title: 'Nur heute', child: 'c' }] })
    expect(copyItems(messages).filter(i => i.id.startsWith('more.'))).toEqual([
      { id: 'more.tabs.0.title', text: 'Zimmer' },
      { id: 'more.tabs.2.title', text: 'Nur heute' }
    ])
  })
})

describe('modelPolicyCheck', () => {
  it('sends every copy item with the locale and returns the flagged ones as problems', async () => {
    const judge = new MockLanguageModelV4({ doGenerate: [verdict([{ id: 'a.text', category: 'scarcity', reason: 'Implies rooms are running out.' }])] })
    const problems = await modelPolicyCheck(judge)([{ id: 'a.text', text: 'Nur noch' }, { id: 'b.text', text: 'heute buchen' }], 'de-DE')
    expect(problems).toEqual(['Policy check: a.text "Nur noch" (scarcity): Implies rooms are running out.'])
    const prompt = promptText(judge.doGenerateCalls[0]!)
    expect(prompt).toContain('"Nur noch"')
    expect(prompt).toContain('"heute buchen"')
    expect(prompt).toContain('de-DE')
    expect(prompt).toMatch(/together/i)
  })

  it('passes clean copy', async () => {
    const judge = new MockLanguageModelV4({ doGenerate: [verdict([])] })
    expect(await modelPolicyCheck(judge)([{ id: 'a.text', text: 'Zeit zu zweit' }], 'de-DE')).toEqual([])
  })

  it('ignores flags for ids it was not given', async () => {
    const judge = new MockLanguageModelV4({ doGenerate: [verdict([{ id: 'made.up', category: 'urgency', reason: 'x' }])] })
    expect(await modelPolicyCheck(judge)([{ id: 'a.text', text: 'Zeit zu zweit' }], 'de-DE')).toEqual([])
  })
})

describe('composePage with the policy check', () => {
  it('retries when the policy check flags the copy, and passes the problems back', async () => {
    // A phrasing no rule catches: only the policy check can.
    const pressing = 'Sichern Sie sich Ihr Sommerzimmer, bevor es weg ist'
    const model = new MockLanguageModelV4({ doGenerate: [reply(familyPage(t => t.replace('Ein Sommer, an den sich die Kinder erinnern', pressing))), reply(familyPage())] })
    const judge = new MockLanguageModelV4({ doGenerate: [verdict([{ id: 'hero.headline', category: 'scarcity', reason: 'Says rooms are running out.' }]), verdict([])] })
    const result = await composePage({ input: input(), model, policy: modelPolicyCheck(judge) })
    expect(result.source).toBe('model')
    expect(result.attempts[0]!.problems.join(' ')).toContain(pressing)
    expect(promptText(model.doGenerateCalls[1]!)).toContain('Says rooms are running out.')
  })

  it('does not ask the policy check about a page the rules already rejected', async () => {
    const bad = familyPage(t => t.replace('Ein Sommer, an den sich die Kinder erinnern', 'Ab 49 € pro Nacht'))
    const model = new MockLanguageModelV4({ doGenerate: [reply(bad), reply(familyPage())] })
    const judge = new MockLanguageModelV4({ doGenerate: [verdict([])] })
    await composePage({ input: input(), model, policy: modelPolicyCheck(judge) })
    expect(judge.doGenerateCalls).toHaveLength(1)
  })

  it('serves the standard page when the policy check fails (fail closed)', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [reply(familyPage())] })
    const result = await composePage({ input: input(), model, policy: async () => {
      throw new Error('judge overloaded')
    } })
    expect(result).toMatchObject({ source: 'fallback', fallbackReason: 'policy-error' })
  })

  it('uses the composer model for the policy check by default', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [reply(familyPage()), verdict([])] })
    const result = await composePage({ input: input(), model })
    expect(result.source).toBe('model')
    expect(model.doGenerateCalls).toHaveLength(2)
  })
})
