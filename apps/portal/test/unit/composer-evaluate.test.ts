import { describe, expect, it } from 'vitest'
import { copyLanguage, evaluatePage } from '../../server/composer/evaluate'
import { composePage, type ComposeResult } from '../../server/composer/compose'
import { PERSONA_SURFACES } from '../../server/a2ui/fixtures'
import { getPersona, type PersonaId } from '../../server/mocks/personas'
import { inferIntent } from '../../server/personalization/intent'

/** A ComposeResult as if the model had written the hand-written page. */
function asModelResult(persona: PersonaId): ComposeResult {
  const { messages, data } = PERSONA_SURFACES[persona]()
  return { messages, data, intent: inferIntent(getPersona(persona).input), source: 'model', attempts: [{ problems: [] }] }
}

type Message = { createSurface: { components: Array<Record<string, unknown>> } }

describe('copyLanguage', () => {
  it.each([
    ['de', 'Ein Sommer, an den sich die Kinder erinnern. Zimmer für Ihre Familie'],
    ['es', 'Bienvenido de nuevo a Madrid. Para tu viaje de trabajo, con espacio de coworking'],
    ['fr', 'Un week-end à deux face à la mer. Le temps de ralentir, ensemble'],
    ['en', 'Stay in the heart of Seville, with a patio and the old town nearby']
  ])('detects %s', (lang, text) => {
    expect(copyLanguage([text])).toBe(lang)
  })

  it('is undefined when there is too little text', () => {
    expect(copyLanguage(['Spa'])).toBeUndefined()
  })
})

describe('evaluatePage', () => {
  it.each(Object.keys(PERSONA_SURFACES) as PersonaId[])('passes the hand-written %s page', (persona) => {
    expect(evaluatePage(asModelResult(persona))).toMatchObject({ pass: true, failures: [] })
  })

  it('fails a page in the wrong language', () => {
    const result = asModelResult('couple-fr')
    const hero = (result.messages as Message[])[0]!.createSurface.components.find(c => c.id === 'hero')!
    const german = asModelResult('family-de')
    for (const c of (result.messages as Message[])[0]!.createSurface.components) {
      const de = (german.messages as Message[])[0]!.createSurface.components.find(g => g.component === c.component)
      for (const key of ['headline', 'subhead', 'title', 'pitch', 'text']) if (typeof c[key] === 'string' && typeof de?.[key] === 'string') c[key] = de[key]
    }
    expect(hero.headline).toBe('Ein Sommer, an den sich die Kinder erinnern')
    expect(evaluatePage(result).failures).toContainEqual(expect.stringContaining('language'))
  })

  it('fails the standard page', async () => {
    const fallback = await composePage({ input: structuredClone(getPersona('cold-start').input) })
    expect(evaluatePage(fallback).failures).toContainEqual(expect.stringContaining('standard page'))
  })

  it('fails when the copy language cannot be told', () => {
    const result = asModelResult('family-de')
    for (const c of (result.messages as Message[])[0]!.createSurface.components) {
      for (const key of ['headline', 'subhead', 'title', 'pitch', 'text']) if (typeof c[key] === 'string') c[key] = 'Spa'
    }
    expect(evaluatePage(result).failures).toContainEqual(expect.stringContaining('language'))
  })

  it('reads tab titles too: a page whose only copy is tab titles is still told', () => {
    const result = asModelResult('family-de')
    const components = (result.messages as Message[])[0]!.createSurface.components
    for (const c of components) {
      for (const key of ['headline', 'subhead', 'title', 'pitch', 'text']) if (typeof c[key] === 'string') c[key] = 'Spa'
    }
    const layout = components.find(c => c.id === 'layout')!
    const [first, ...rest] = layout.main as string[]
    layout.main = ['more', ...rest]
    components.push({ id: 'more', component: 'Tabs', tabs: [{ title: 'Ein Sommer, an den sich die Kinder erinnern werden, mit Zimmern für die ganze Familie', child: first }] })
    expect(evaluatePage(result)).toMatchObject({ language: 'de' })
  })

  it('fails a page the guardrails reject', () => {
    const result = asModelResult('family-de')
    const hero = (result.messages as Message[])[0]!.createSurface.components.find(c => c.id === 'hero')!
    hero.headline = 'Ab 49 € pro Nacht'
    expect(evaluatePage(result).failures).toContainEqual(expect.stringContaining('numbers or prices'))
  })
})
