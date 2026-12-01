// The composer (research §2, step 5): one model call writes the first page
// as A2UI Express. The model only picks blocks, their order, the hero image
// and the copy; every fact is a binding into the data model the server
// builds from tool results, which is injected after the guardrails pass.
//
// Pipeline: intent → page data → brief → model → A2UI parser (schema) →
// guardrails (truth, rule-based copy filter) → model policy check of the
// copy → one retry with the problems → standard page.
import { generateText, type LanguageModel, type ModelMessage } from 'ai'
import { A2uiError, A2uiGenerator, CatalogConfig, ExpressFormatFactory, type A2uiRequestProcessor } from '@a2ui/agent'
import { personalizationInputSchema, type PersonalizationInput } from '../../shared/profile/schema'
import type { PageData } from '../../shared/hotel/page-data'
import { composerCatalogApi, HOTEL_CATALOG_ID } from '../../shared/a2ui/hotel-catalog'
import { HOTELS } from '../mocks/network'
import { getPersona } from '../mocks/personas'
import { inferIntent, reasonText, type Intent } from '../personalization/intent'
import { buildPageData } from '../a2ui/page-data'
import { PAGE_SURFACE_ID, standardPage } from '../a2ui/fixtures'
import { checkPage, copyItems } from './guardrails'
import { modelPolicyCheck, type PolicyCheck } from './policy'
import { pageKey, type PageCache } from './page-cache'
import type { SingleFlight } from './single-flight'

export interface ComposeAttempt {
  /** Why the page was rejected; empty when it was used. */
  problems: string[]
}

export interface ComposeResult {
  /** A2UI messages for the client, with the server data model injected. */
  messages: unknown[]
  data: PageData
  intent: Intent
  source: 'model' | 'fallback'
  fallbackReason?: 'no-model' | 'invalid' | 'model-error' | 'policy-error' | 'timeout' | 'aborted' | 'rate-limited'
  /** For model pages: served from the page cache, with no model call. */
  cached?: boolean
  attempts: ComposeAttempt[]
}

export interface ComposeOptions {
  input: PersonalizationInput
  /** Without a model the visitor gets the standard page. */
  model?: LanguageModel
  /** The copy policy check after the rules; by default the model reads the copy. */
  policy?: PolicyCheck
  /** Model calls, including the retry. */
  maxAttempts?: number
  /** Deadline for all model calls together; then the standard page. */
  timeoutMs?: number
  /** E.g. the client went away. */
  abortSignal?: AbortSignal
  /** Composed pages by what the model saw; hits need no model call. */
  cache?: PageCache
  /**
   * Asked once before composing (up to `maxAttempts` model calls plus their
   * policy checks). False serves the standard page: the rate limit.
   */
  allowModelCall?: () => boolean
  /**
   * Concurrent misses with the same brief share one composition: one rate
   * limit check and one set of model calls.
   */
  flights?: SingleFlight
}

type FallbackReason = NonNullable<ComposeResult['fallbackReason']>

/** One composition: the model's page, or why there is none. */
interface Composition {
  messages?: unknown[]
  reason?: FallbackReason
  attempts: ComposeAttempt[]
}

export interface PageBasis {
  /** The validated profile the page is built from. */
  input: PersonalizationInput
  intent: Intent
  data: PageData
}

function basisOf(input: PersonalizationInput): PageBasis {
  const intent = inferIntent(input)
  const data = buildPageData({
    hotelId: intent.hotelId,
    locale: input.ctx.locale,
    stay: intent.stay,
    signals: intent.reasons.map(r => reasonText(r, input.ctx.locale))
  })
  return { input, intent, data }
}

/**
 * Intent and page data for a visitor profile, whatever it holds. A profile
 * that is invalid, or whose signals the tools reject (an unknown hotel, a
 * stay that ends before it starts), gives the page without those signals,
 * then the cold-start page: a visitor always gets a page.
 */
export function pageBasis(raw: unknown): PageBasis {
  const parsed = personalizationInputSchema.safeParse(raw)
  if (parsed.success) {
    const input = parsed.data
    const { network: _network, ...withoutNetwork } = input
    for (const candidate of [input, { ...withoutNetwork, session: { searches: [], viewed: [], clicked: [] } }]) {
      try {
        return basisOf(candidate)
      } catch {
        // try with less
      }
    }
  }
  // No details of the input are logged: it is personal data.
  console.warn('[composer] visitor profile unusable, serving the cold-start page')
  return basisOf(structuredClone(getPersona('cold-start').input))
}

/** The standard page for a visitor: no model, the server's data only. */
export function standardPageFor(raw: unknown): { messages: unknown[], data: PageData } {
  const { intent, data } = pageBasis(raw)
  return standardPage(data, intent.segment)
}

export const DEFAULT_COMPOSE_TIMEOUT_MS = 15_000

let cachedProcessor: A2uiRequestProcessor | undefined

/** The A2UI processor for the hotel catalog: prompt snippet and parser. */
function processor(): A2uiRequestProcessor {
  cachedProcessor ??= new A2uiGenerator(
    [new CatalogConfig(composerCatalogApi as never)],
    undefined,
    // Only createSurface: the prompt then teaches no data-model writes.
    new ExpressFormatFactory({ surfaceId: PAGE_SURFACE_ID, allowedMessages: ['createSurface'] })
  ).createProcessor({ '1.0': { supportedCatalogIds: [HOTEL_CATALOG_ID] } })
  return cachedProcessor
}

export function systemPrompt(): string {
  return `You compose the first page a visitor sees on a hotel booking site.
Answer with one short sentence, then one <a2ui> block that creates the surface "page".

## The page
1. root = Column([hero, booking, layout]), with layout = BookingLayout([...main sections], [...side sections]). Main sections: offers, rooms, experiences, reviews. Side sections, in this order when used: quote, local, trust.
2. hero = HotelHero(headline, subhead, $/hotel, $/assets/<id>, mood, cta). Pick the asset id from the brief that best fits the visitor. The cta is optional: Button(label, "primary", Event("scrollTo", {section: "<a section variable>"})) with label = Text("...").
3. Sections. Choose two to four main sections and order them by what matters most to this visitor; add the side sections that apply. Leave out those the brief marks unavailable:
   - booking = BookingWidget($/booking, Event("searchAvailability", {booking: $/booking}))
   - quote = RateSummary($/quote, $/hotel, $/booking, Event("startBooking", {quote: $/quote})), always, also before a room is chosen: it then shows how to choose one, and later the chosen rate and Continue
   - offers = OfferGrid(title, _template($/offers, offer_card)) with offer_card = OfferCard($, pitch, Event("viewOffer", {offerId: $id}))
   - rooms = RoomList(title, _template($/rooms, room_card)) with room_card = RoomCard($, pitch, $/choice, Event("selectRoom", {roomId: $id, booking: $/booking, choice: $/choice}))
   - experiences = ExperienceGrid(title, _template($/experiences, experience_card)) with experience_card = ExperienceCard($, pitch)
   - local = LocalInfo(title, $/weather, note)
   - reviews = ReviewHighlights(title, $/reviews)
   - trust = TrustBar(["bestPrice", "securePayment", "directSupport"], $/quote/freeCancellation), without the second argument when there is no quote
   Optional, in the main sections:
   - a photo = Image($/assets/<id>/url, $/assets/<id>/alt, "cover", "largeFeature"), with both paths on the same asset id from the brief; never write an image URL
   - tabs = Tabs([{title: "...", child: <section>}, ...]) to group two or three main sections the visitor may compare; never put rooms in tabs, and the cta must not scroll to a section inside tabs
   Use no other components, bindings or events.

## Facts
Never write a fact. Prices, availability, names of rooms and offers, reviews, weather, cancellation terms and images reach the page only through the bindings above. Never assign data (no "$/path = value").

## Copy
Headline, subhead, titles, pitches, the note and the button label:
- in the visitor's language (the locale in the brief), warm, specific to their trip, short;
- no digits, prices or currencies;
- no urgency or scarcity, such as "only a few left", "hurry" or "today only";
- no claims about cancellation, best price, discounts or guarantees (the page shows those from data);
- no links or e-mail addresses, and no mention of personal data.

${processor().promptSnippet}`
}

/** What the model knows about the visit and the page data. No prices, no raw history. */
export function buildBrief(input: PersonalizationInput, intent: Intent, data: PageData): string {
  const hotel = HOTELS.find(h => h.id === data.hotel.id)
  const lines = [
    '# Visitor',
    `- locale: ${input.ctx.locale} (write all copy in this language)`,
    `- device: ${input.ctx.device}`,
    `- trip type: ${intent.segment}`,
    ...intent.reasons.map(r => `- signal: ${reasonText(r, 'en-GB')}`),
    '',
    '# Hotel',
    `- ${data.hotel.name}, ${data.hotel.city}${hotel?.tags.length ? ` (${hotel.tags.join(', ')})` : ''}`,
    '',
    '# Data on the page (bind it, never copy it)',
    '- assets (for the hero and images):',
    ...Object.entries(data.assets).map(([id, a]) => `  - ${id}: ${a.alt}`),
    `- offers: ${data.offers.length ? data.offers.map(o => `${o.name} (${o.includes.join(', ')})`).join('; ') : 'none, so leave out OfferGrid'}`,
    `- rooms: ${data.rooms.map(r => `${r.name}${r.tags.length ? ` (${r.tags.join(', ')})` : ''}`).join('; ')}`,
    `- experiences: ${data.experiences.length ? data.experiences.map(x => x.name).join('; ') : 'none, so leave out ExperienceGrid'}`,
    `- reviews: ${data.reviews.length ? 'available' : 'none, so leave out ReviewHighlights'}`,
    `- quote: ${data.quote ? `available (${data.quote.roomName})` : 'none yet (no room chosen); RateSummary shows how to choose one'}`,
    `- weather: ${data.weather ? 'available' : 'unavailable, so leave out LocalInfo'}`,
    `- booking: ${data.booking.checkIn ? 'dates chosen' : 'no dates yet'}`
  ]
  return lines.join('\n')
}

/** Parses the model's answer and checks it. Returns the messages or the problems. */
function review(text: string, data: PageData): { messages: unknown[], problems: string[] } {
  let messages: unknown[]
  try {
    messages = processor().parseResponse(text).flatMap(part => (part.type === 'a2ui' ? part.a2ui : []))
  } catch (err) {
    const message = err instanceof A2uiError || err instanceof Error ? err.message : String(err)
    return { messages: [], problems: [`The A2UI is invalid: ${message}`] }
  }
  return { messages, problems: checkPage(messages, data).map(v => v.message) }
}

/** The model's page with the server data, marked as composed with AI. */
function withData(messages: unknown[], serverData: PageData): { messages: unknown[], data: PageData } {
  const data = { ...serverData, personalization: { ...serverData.personalization, ai: true } }
  return { data, messages: withDataModel(messages, data) }
}

function withDataModel(messages: unknown[], data: PageData): unknown[] {
  return messages.map((m) => {
    const message = m as { createSurface?: Record<string, unknown> }
    return message.createSurface ? { ...message, createSurface: { ...message.createSurface, dataModel: data } } : m
  })
}

export async function composePage(options: ComposeOptions): Promise<ComposeResult> {
  const { model, cache } = options
  const { input, intent, data } = pageBasis(options.input)
  const fallback = (fallbackReason: FallbackReason, attempts: ComposeAttempt[]): ComposeResult =>
    ({ messages: standardPage(data, intent.segment).messages, data, intent, source: 'fallback', fallbackReason, attempts })

  if (!model) return fallback('no-model', [])

  const system = systemPrompt()
  const brief = buildBrief(input, intent, data)
  const key = pageKey(system, brief)
  // Same brief, so the same page; checked again against this visitor's data.
  const reuse = (messages: unknown[]): ComposeResult | undefined => checkPage(messages, data).length
    ? undefined
    : { ...withData(messages, data), intent, source: 'model', cached: true, attempts: [] }
  const hit = cache?.get(key)
  const cached = hit && reuse(hit)
  if (cached) return cached

  const compose = () => composeFresh(options, model, { system, brief, key, input, data })
  let outcome: Composition
  let shared: boolean
  for (let round = 0; ; round++) {
    const flight = options.flights?.run(key, compose) ?? { shared: false, result: compose() }
    shared = flight.shared
    outcome = await untilAborted(flight.result, options.abortSignal)
    // The visitor who started it left: the next one in line leads, the others join it.
    if (!shared || outcome.reason !== 'aborted' || options.abortSignal?.aborted || round >= 2) break
  }
  if (!outcome.messages) return fallback(outcome.reason ?? 'invalid', shared ? [] : outcome.attempts)
  if (shared) return reuse(outcome.messages) ?? fallback('invalid', [])
  return { ...withData(outcome.messages, data), intent, source: 'model', cached: false, attempts: outcome.attempts }
}

/** The composition, or 'aborted' as soon as this visitor leaves (a shared one goes on for the others). */
function untilAborted(composition: Promise<Composition>, signal?: AbortSignal): Promise<Composition> {
  if (!signal) return composition
  const aborted: Composition = { reason: 'aborted', attempts: [] }
  if (signal.aborted) return Promise.resolve(aborted)
  return new Promise((resolve, reject) => {
    const onAbort = () => resolve(aborted)
    signal.addEventListener('abort', onAbort, { once: true })
    composition.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

/** Rate limit, model calls with one retry, guardrails and policy check; caches the page it accepts. */
async function composeFresh(
  options: ComposeOptions,
  model: LanguageModel,
  { system, brief, key, input, data }: { system: string, brief: string, key: string, input: PersonalizationInput, data: PageData }
): Promise<Composition> {
  const { maxAttempts = 2, timeoutMs = DEFAULT_COMPOSE_TIMEOUT_MS, cache } = options
  const fallback = (reason: FallbackReason, attempts: ComposeAttempt[]): Composition => ({ reason, attempts })
  if (options.allowModelCall && !options.allowModelCall()) return fallback('rate-limited', [])

  const policy = options.policy ?? modelPolicyCheck(model)
  const conversation: ModelMessage[] = [{ role: 'user', content: brief }]
  const attempts: ComposeAttempt[] = []
  const deadline = AbortSignal.timeout(timeoutMs)
  const abortSignal = options.abortSignal ? AbortSignal.any([options.abortSignal, deadline]) : deadline
  for (let i = 0; i < maxAttempts; i++) {
    let text: string
    let cutOff: boolean
    try {
      // No SDK retries: the retry below is the only one, so a visit costs at most `maxAttempts` calls.
      const result = await generateText({ model, system, messages: conversation, maxOutputTokens: 4_000, maxRetries: 0, abortSignal })
      text = result.text
      cutOff = result.finishReason === 'length'
    } catch (err) {
      attempts.push({ problems: [`The model call failed: ${err instanceof Error ? err.message : String(err)}`] })
      const reason = options.abortSignal?.aborted ? 'aborted' : deadline.aborted ? 'timeout' : 'model-error'
      return fallback(reason, attempts)
    }
    const { messages, problems } = cutOff
      ? { messages: [], problems: ['The answer was cut off at the token limit. Write a shorter page.'] }
      : review(text, data)
    if (!problems.length) {
      try {
        problems.push(...await policy(copyItems(messages), input.ctx.locale, abortSignal))
      } catch (err) {
        // Fail closed: copy that was not checked is not shown.
        attempts.push({ problems: [`The policy check failed: ${err instanceof Error ? err.message : String(err)}`] })
        const reason = options.abortSignal?.aborted ? 'aborted' : deadline.aborted ? 'timeout' : 'policy-error'
        return fallback(reason, attempts)
      }
    }
    attempts.push({ problems })
    if (!problems.length) {
      cache?.set(key, messages)
      return { messages, attempts }
    }
    conversation.push(
      { role: 'assistant', content: text },
      { role: 'user', content: `The page was rejected:\n${problems.map(p => `- ${p}`).join('\n')}\nWrite the whole page again and fix these. The same rules apply.` }
    )
  }
  return fallback('invalid', attempts)
}
