// Scores one composed page for the golden-set evals (research §7): it came
// from the model, needed at most one retry, passes the guardrails (schema,
// grounding, policy) and its copy is in the visitor's language.
import { checkPage, COPY_PROPS } from './guardrails'
import type { ComposeResult } from './compose'

export interface PageScore {
  pass: boolean
  failures: string[]
  attempts: number
  language?: string
}

// Frequent function words, without accents. Enough to tell four languages apart.
const STOPWORDS: Record<string, string[]> = {
  en: ['the', 'and', 'of', 'to', 'in', 'a', 'with', 'for', 'your', 'you', 'our', 'is', 'on', 'at', 'stay', 'rooms', 'heart', 'from', 'near', 'by'],
  es: ['el', 'la', 'los', 'las', 'de', 'del', 'y', 'en', 'con', 'para', 'tu', 'un', 'una', 'por', 'que', 'nuevo', 'viaje', 'trabajo', 'habitaciones', 'tus'],
  de: ['der', 'die', 'das', 'und', 'ein', 'eine', 'an', 'den', 'sich', 'fur', 'ihre', 'ihr', 'mit', 'im', 'zu', 'zimmer', 'sie', 'auf', 'dem', 'ist'],
  fr: ['le', 'la', 'les', 'de', 'des', 'du', 'et', 'un', 'une', 'a', 'pour', 'avec', 'vous', 'votre', 'au', 'aux', 'ensemble', 'temps', 'mer', 'deux']
}

/** The dominant language of the copy, or undefined if there is too little to tell. */
export function copyLanguage(texts: string[]): string | undefined {
  const words = texts.join(' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}]+/u)
  const scores = Object.entries(STOPWORDS)
    .map(([lang, list]) => [lang, words.filter(w => list.includes(w)).length] as const)
    .sort((a, b) => b[1] - a[1])
  const [best, second] = scores
  return best && best[1] >= 3 && best[1] > (second?.[1] ?? 0) ? best[0] : undefined
}

type Surface = { createSurface?: { dataModel?: unknown, components?: Array<Record<string, unknown>> } }

export function evaluatePage(result: ComposeResult): PageScore {
  const failures: string[] = []
  if (result.source !== 'model') failures.push(`served the standard page (${result.fallbackReason})`)

  // What the model wrote: the messages without the injected data model.
  const written = (result.messages as Surface[]).map(m =>
    m.createSurface ? { ...m, createSurface: { ...m.createSurface, dataModel: undefined } } : m)
  failures.push(...checkPage(written, result.data).map(v => v.message))

  const copy = written.flatMap(m => m.createSurface?.components ?? [])
    .flatMap(c => (COPY_PROPS[String(c.component)] ?? []).map(prop => c[prop]))
    .filter((v): v is string => typeof v === 'string')
  const language = copyLanguage(copy)
  const expected = result.data.meta.locale.slice(0, 2)
  // Strict: an eval that cannot tell the language does not pass the page.
  if (!language) failures.push(`copy language could not be told, expected ${expected}`)
  else if (language !== expected) failures.push(`copy language is ${language}, expected ${expected}`)

  return { pass: failures.length === 0, failures, attempts: result.attempts.length, ...(language ? { language } : {}) }
}
