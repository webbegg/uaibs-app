// Truth and policy guardrails for a page the model composed (research §2,
// step 6). They run after the A2UI parser has checked the messages against
// the catalog schemas, and before anything reaches the visitor.
//
// An allowlist, not a denylist: each component the landing page uses has a
// fixed set of props, and each prop one kind of value. Anything else (function
// calls, accessibility text, extensions, components the page does not use,
// unreachable components) is rejected.
//
// - Truth: the model writes no data. Every fact is a binding into the data
//   model the server built from tool results, and each binding must point at
//   data of the right kind for its component.
// - Actions: each event only from its own component, with its full context.
// - Policy, first pass: copy the model writes uses only Latin letters and
//   common punctuation, and has no numbers or prices, no unambiguous urgency
//   or scarcity, no claims only data may make (free cancellation, best
//   price, discounts) and no links. These rules are a fast filter, not the
//   policy: a phrase list can never cover every wording. The model policy
//   check (policy.ts) reads all the copy afterwards.
import type { PageData } from '../../shared/hotel/page-data'
import { HOTEL_CATALOG_ID } from '../../shared/a2ui/hotel-catalog'
import { PAGE_SURFACE_ID } from '../a2ui/fixtures'

export type ViolationCode
  = | 'structure' | 'data-write' | 'component' | 'prop' | 'prop-value'
    | 'unknown-path' | 'binding-path' | 'action'
    | 'copy-chars' | 'copy-number' | 'copy-urgency' | 'copy-claim' | 'copy-url'

export interface Violation {
  code: ViolationCode
  componentId?: string
  message: string
}

type Component = Record<string, unknown> & { id: string, component: string }

/** Paths the page's own actions fill after it is drawn (selectRoom writes the quote), so they may be empty at first. */
const FILLED_LATER = new Set(['/quote'])

// --- Components and their props --------------------------------------------

/**
 * - copy: a literal string the model writes (policy-checked)
 * - choice: a literal enum or number (the catalog schema checks the value)
 * - choices: a list of literal enums
 * - ref, refs: child component ids
 * - tabs: a list of `{ title: copy, child: ref }`
 * - template: a grid repeating its card over its list
 * - binding: a data-model path (see BINDINGS)
 * - action: an event (see EVENTS)
 */
type Kind = 'copy' | 'choice' | 'choices' | 'ref' | 'refs' | 'tabs' | 'template' | 'binding' | 'action'

const LAYOUT = { justify: 'choice', align: 'choice', weight: 'choice' } as const

const COMPONENTS: Record<string, Record<string, Kind>> = {
  Column: { children: 'refs', ...LAYOUT },
  Row: { children: 'refs', ...LAYOUT },
  List: { children: 'refs', direction: 'choice', align: 'choice', weight: 'choice' },
  Card: { child: 'ref', weight: 'choice' },
  Button: { child: 'ref', variant: 'choice', action: 'action', weight: 'choice' },
  Text: { text: 'copy', variant: 'choice', weight: 'choice' },
  Icon: { name: 'choice', weight: 'choice' },
  Divider: { axis: 'choice', weight: 'choice' },
  // Images come from the hotel's assets only: the url and its alt text are bindings.
  Image: { url: 'binding', description: 'binding', fit: 'choice', variant: 'choice', weight: 'choice' },
  Tabs: { tabs: 'tabs', weight: 'choice' },
  // No PersonalizationNotice: pages show none for now (product decision, 2026-11-30).
  HotelHero: { headline: 'copy', subhead: 'copy', hotel: 'binding', asset: 'binding', mood: 'choice', cta: 'ref' },
  BookingWidget: { booking: 'binding', action: 'action' },
  RateSummary: { quote: 'binding', hotel: 'binding', booking: 'binding', action: 'action' },
  BookingLayout: { main: 'refs', aside: 'refs' },
  OfferGrid: { title: 'copy', children: 'template' },
  RoomList: { title: 'copy', children: 'template' },
  ExperienceGrid: { title: 'copy', children: 'template' },
  OfferCard: { offer: 'binding', pitch: 'copy', action: 'action' },
  RoomCard: { room: 'binding', pitch: 'copy', choice: 'binding', action: 'action' },
  ExperienceCard: { experience: 'binding', pitch: 'copy' },
  ReviewHighlights: { title: 'copy', reviews: 'binding' },
  LocalInfo: { title: 'copy', weather: 'binding', note: 'copy' },
  TrustBar: { badges: 'choices', freeCancellation: 'binding' }
}

/** Props whose literal strings the model writes, per component. */
export const COPY_PROPS: Record<string, string[]> = Object.fromEntries(
  Object.entries(COMPONENTS).map(([name, props]) => [name, Object.keys(props).filter(p => props[p] === 'copy')])
)

const ASSET_FIELD = /^\/assets\/[a-z0-9_]+\/(?:url|alt)$/
const assetOf = (path: string | undefined) => path?.split('/')[2]

/** Where each binding may point. `''` is the item of a template. */
const BINDINGS: Record<string, (path: string) => boolean> = {
  'HotelHero.hotel': p => p === '/hotel',
  'HotelHero.asset': p => /^\/assets\/[a-z0-9_]+$/.test(p),
  'Image.url': p => ASSET_FIELD.test(p) && p.endsWith('/url'),
  'Image.description': p => ASSET_FIELD.test(p) && p.endsWith('/alt'),
  'BookingWidget.booking': p => p === '/booking',
  'RateSummary.quote': p => p === '/quote',
  'RateSummary.hotel': p => p === '/hotel',
  'RateSummary.booking': p => p === '/booking',
  'ReviewHighlights.reviews': p => p === '/reviews',
  'LocalInfo.weather': p => p === '/weather',
  'TrustBar.freeCancellation': p => p === '/quote/freeCancellation',
  'OfferCard.offer': p => p === '',
  'RoomCard.room': p => p === '',
  'RoomCard.choice': p => p === '/choice',
  'ExperienceCard.experience': p => p === ''
}

/** The only templates: each grid repeats its own card over its own list. */
const TEMPLATES: Record<string, { path: string, card: string }> = {
  OfferGrid: { path: '/offers', card: 'OfferCard' },
  RoomList: { path: '/rooms', card: 'RoomCard' },
  ExperienceGrid: { path: '/experiences', card: 'ExperienceCard' }
}

// --- Actions ----------------------------------------------------------------

type ContextRule = { binding: string } | { literal: RegExp }

/** The one event each action prop may fire, with its exact context. */
const EVENTS: Record<string, { name: string, context: Record<string, ContextRule> }> = {
  'BookingWidget.action': { name: 'searchAvailability', context: { booking: { binding: '/booking' } } },
  'RateSummary.action': { name: 'startBooking', context: { quote: { binding: '/quote' } } },
  'OfferCard.action': { name: 'viewOffer', context: { offerId: { binding: 'id' } } },
  'RoomCard.action': { name: 'selectRoom', context: { roomId: { binding: 'id' }, booking: { binding: '/booking' }, choice: { binding: '/choice' } } },
  'Button.action': { name: 'scrollTo', context: { section: { literal: /^[a-z][a-z_]*$/ } } }
}

/** Every event a composed page can fire. */
export const PAGE_EVENT_NAMES: readonly string[] = [...new Set(Object.values(EVENTS).map(e => e.name))]

// --- Copy -------------------------------------------------------------------

// Matched against lower-case text without accents or invisible characters.
const COPY_RULES: Array<[ViolationCode, RegExp, string]> = [
  ['copy-url', /https?:|www\.|mailto:|javascript:|\S@\S|\]\(|\b[a-z0-9-]{2,}\.(?:com|net|org|io|es|de|fr|eu|co|info|app|ly|me|shop|travel|hotels?|biz|online|site|xyz|link|page|club)\b/, 'links and e-mail addresses'],
  ['copy-number', /\p{N}|\p{Sc}|\b(?:eur|euros?|usd|dollars?|dolares|chf|gbp)\b|\b(?:pro|per|por|par) (?:nacht|night|noche|nuit)\b/u, 'numbers or prices'],
  // Only phrasings that are pressure in any context; the policy check reads the rest.
  ['copy-urgency', new RegExp([
    // en
    '\\bhurry (?:up|now)\\b', '\\bonly (?:a )?few\\b', '\\bfew (?:\\w+ )?left\\b', '\\b(?:rooms?|spots?|places?) left\\b', 'selling (?:out|fast|quickly)', 'last chance',
    '\\blast (?:few )?rooms?\\b', 'almost (?:gone|full|sold out)', '\\blimited (?:availability|offer|time|rooms?|places|spots)', 'limited-time', 'today only', 'ends soon',
    'while (?:stocks?|supplies) last', 'sold out', 'going fast', 'filling up',
    // de
    '\\bnur noch (?:heute|wenige|\\w+ (?:zimmer|platze?))', '\\bwenige (?:freie )?(?:zimmer|platze?)\\b', '\\bbegrenzt', '\\bbeeil', 'letzte (?:chance|zimmer|gelegenheit)', 'nur heute',
    'fast ausgebucht', 'ausverkauft', 'schnell (?:sein|zugreifen)', 'nur fur kurze zeit', 'werden knapp',
    // es
    'date prisa', 'ultim[ao]s? (?:habitacion|plaza|oportunidad|unidad|dia)', 'solo quedan', 'quedan (?:muy )?pocas', 'pocas habitaciones', '(?:oferta|tiempo|disponibilidad|plazas) (?:muy )?limitad',
    'no te lo pierdas', 'solo hoy', 'se agota', 'se estan agotando', 'casi complet',
    // fr
    'depechez', '(?:plus|ne reste) que (?:\\w+ )?(?:chambre|place)', 'derniere chance', 'dernieres? (?:chambre|place)', 'aujourd\'?hui seulement', '(?:duree|offre|disponibilite) limitee',
    'places limitees', 'ne manquez pas', 'presque complet', 'ne tardez pas'
  ].join('|')), 'urgency or scarcity'],
  ['copy-claim', new RegExp([
    'free cancel', 'cancelacion gratuita', 'kostenlose? storn', 'annulation gratuite',
    'best (?:price|rate)', 'lowest price', 'cheapest', 'price (?:match|guarantee)', 'mejor precio', 'precio mas bajo', 'besten? preis', 'preisgarantie', 'gunstigst',
    'meilleur prix', 'prix le plus bas', 'prix garanti', 'discount', 'rabatt', 'descuento', 'rebaja', 'free upgrade', 'kostenlose[sn]? upgrade'
  ].join('|')), 'claims that only booking data may make']
]

/** NFKC folds fullwidth forms; format characters (zero-width) are dropped; runs of spaces collapse, as in HTML. */
function normalize(text: string): string {
  return text.normalize('NFKC').replace(/\p{Cf}/gu, '').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').toLowerCase()
}

/**
 * The characters copy may use, as the visitor receives them: ASCII, Latin-1,
 * Latin Extended-A/B (accents, œ, ß), common punctuation and currency signs
 * (prices are caught by the number rule). Small capitals, IPA letters, Roman
 * numerals, other scripts, emoji and zero-width characters fall outside.
 */
const ALLOWED_RANGES: Array<[number, number]> = [
  [0x09, 0x0a], [0x0d, 0x0d], [0x20, 0x7e], // tab, newline, ASCII
  [0xa0, 0x24f], // Latin-1, Latin Extended-A and -B
  [0x2010, 0x2027], [0x2030, 0x205e], // dashes, quotes, ellipsis, primes
  [0x20a0, 0x20cf] // currency signs
]

function allowedChars(text: string): boolean {
  for (const ch of text) {
    const code = ch.codePointAt(0)!
    if (!ALLOWED_RANGES.some(([lo, hi]) => code >= lo && code <= hi)) return false
  }
  return true
}

// --- Helpers ----------------------------------------------------------------

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bindingPath(value: unknown): string | undefined {
  return isObject(value) && typeof value['@path'] === 'string' && Object.keys(value).length === 1 ? value['@path'] : undefined
}

/** A Tabs list: at least one `{ title, child }` and nothing else. */
function isTabList(value: unknown): value is Array<{ title: unknown, child: unknown }> {
  return Array.isArray(value) && value.length > 0
    && value.every(t => isObject(t) && Object.keys(t).length === 2 && 'title' in t && 'child' in t)
}

function isTemplate(value: unknown): value is { componentId: string, path: string } {
  return isObject(value) && typeof value.componentId === 'string' && typeof value.path === 'string' && Object.keys(value).length === 2
}

const isLiteral = (value: unknown) => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'

function resolve(data: unknown, pointer: string): unknown {
  let node = data
  for (const key of pointer.split('/').slice(1)) {
    if (Array.isArray(node) && /^\d+$/.test(key)) node = node[Number(key)]
    else if (isObject(node) && Object.hasOwn(node, key)) node = node[key]
    else return undefined
  }
  return node
}

/** Ids a component refers to as static children. */
function staticRefs(component: Component): string[] {
  const props = COMPONENTS[component.component] ?? {}
  return Object.entries(props).flatMap(([prop, kind]) => {
    const value = component[prop]
    if (kind === 'ref' && typeof value === 'string') return [value]
    if (kind === 'refs' && Array.isArray(value)) return value.filter(v => typeof v === 'string')
    if (kind === 'tabs' && Array.isArray(value)) return value.map(t => isObject(t) ? t.child : undefined).filter(v => typeof v === 'string')
    return []
  })
}

// --- Check ------------------------------------------------------------------

const SURFACE_KEYS = new Set(['surfaceId', 'catalogId', 'components', 'dataModel'])

export function checkPage(messages: unknown[], data: PageData): Violation[] {
  const violations: Violation[] = []
  const add = (code: ViolationCode, message: string, componentId?: string) => violations.push({ code, message, ...(componentId ? { componentId } : {}) })

  const surfaces: Array<Record<string, unknown>> = []
  for (const message of messages) {
    if (!isObject(message)) {
      add('structure', 'a message is not an object')
    } else if ('updateDataModel' in message) {
      add('data-write', 'the model may not write the data model (updateDataModel)')
    } else if (isObject(message.createSurface) && Object.keys(message).every(k => k === 'version' || k === 'createSurface')) {
      surfaces.push(message.createSurface)
    } else {
      add('structure', `only createSurface is allowed, got ${Object.keys(message).filter(k => k !== 'version').join(', ') || 'nothing'}`)
    }
  }
  if (surfaces.length !== 1) {
    add('structure', `expected one createSurface, got ${surfaces.length}`)
    return violations
  }
  const surface = surfaces[0]!
  if (surface.surfaceId !== PAGE_SURFACE_ID || surface.catalogId !== HOTEL_CATALOG_ID) {
    add('structure', `the surface must be "${PAGE_SURFACE_ID}" in the hotel catalog`)
    return violations
  }
  if (surface.dataModel !== undefined) add('data-write', 'the model may not write the data model (createSurface.dataModel)')
  const extra = Object.keys(surface).filter(k => !SURFACE_KEYS.has(k))
  if (extra.length) add('structure', `surface options are not allowed: ${extra.join(', ')}`)

  const components = (Array.isArray(surface.components) ? surface.components : []).filter(isObject) as Component[]
  const byId = new Map(components.map(c => [c.id, c]))

  const root = byId.get('root')
  if (!root) add('structure', 'the page needs a root component')

  // Reachability from root, through static children and templates.
  const templated = new Set<string>()
  const referenced = new Set<string>()
  for (const c of components) {
    for (const id of staticRefs(c)) referenced.add(id)
    if (isTemplate(c.children) && COMPONENTS[c.component]?.children === 'template') templated.add(c.children.componentId)
  }
  const reachable = new Set<string>()
  const queue = root ? ['root'] : []
  while (queue.length) {
    const id = queue.shift()!
    const c = byId.get(id)
    if (!c || reachable.has(id)) continue
    reachable.add(id)
    queue.push(...staticRefs(c))
    if (isTemplate(c.children)) queue.push(c.children.componentId)
  }
  const unreachable = components.filter(c => !reachable.has(c.id)).map(c => c.id)
  if (unreachable.length) add('structure', `components not reachable from root: ${unreachable.join(', ')}`)

  for (const c of components) {
    const where = `${c.component} "${c.id}"`
    const props = COMPONENTS[c.component]
    if (!props) {
      add('component', `${where}: the landing page does not use ${c.component}`, c.id)
      continue
    }
    for (const [prop, value] of Object.entries(c)) {
      if (prop === 'id' || prop === 'component') continue
      const kind = Object.hasOwn(props, prop) ? props[prop] : undefined
      const key = `${c.component}.${prop}`
      if (!kind) {
        add('prop', `${where}: "${prop}" is not allowed`, c.id)
        continue
      }
      switch (kind) {
        case 'copy': {
          if (bindingPath(value) !== undefined) add('binding-path', `${where}.${prop} must be written, not bound to data`, c.id)
          else if (typeof value !== 'string') add('prop-value', `${where}.${prop} must be plain text`, c.id)
          else checkCopy(value, msg => add(msg[0], `${where}.${prop} contains ${msg[1]}: "${value}"`, c.id))
          break
        }
        case 'choice':
          if (!isLiteral(value)) add('prop-value', `${where}.${prop} must be a literal value`, c.id)
          break
        case 'choices':
          if (!Array.isArray(value) || !value.every(v => typeof v === 'string')) add('prop-value', `${where}.${prop} must be a list of values`, c.id)
          break
        case 'ref':
          if (typeof value !== 'string' || !byId.has(value)) add('prop-value', `${where}.${prop} must name a component`, c.id)
          break
        case 'refs':
          if (!Array.isArray(value) || !value.every(v => typeof v === 'string' && byId.has(v))) add('prop-value', `${where}.${prop} must list components`, c.id)
          break
        case 'tabs':
          if (!isTabList(value) || !value.every(t => typeof t.title === 'string' && typeof t.child === 'string' && byId.has(t.child))) {
            add('prop-value', `${where}.${prop} must list tabs, each a written title and a component`, c.id)
          } else {
            value.forEach((t, i) => checkCopy(t.title as string, msg => add(msg[0], `${where}.${prop}[${i}].title contains ${msg[1]}: "${String(t.title)}"`, c.id)))
          }
          break
        case 'template': {
          const rule = TEMPLATES[c.component]!
          const target = isTemplate(value) ? byId.get(value.componentId) : undefined
          if (!isTemplate(value) || rule.path !== value.path || target?.component !== rule.card) {
            add('binding-path', `${where} may only repeat a ${rule.card} over ${rule.path}`, c.id)
          } else if (!Array.isArray(resolve(data, value.path))) {
            add('unknown-path', `${where}: no list at ${value.path}`, c.id)
          }
          break
        }
        case 'binding': {
          const path = bindingPath(value)
          const allowed = BINDINGS[key]
          if (path === undefined) {
            add('prop-value', `${where}.${prop} must be bound to data`, c.id)
          } else if (!allowed?.(path)) {
            add('binding-path', `${where}.${prop} may not be bound to "${path}"`, c.id)
          } else if (path === '') {
            if (!templated.has(c.id) || referenced.has(c.id)) add('binding-path', `${where} binds its item but is not only a template card`, c.id)
          } else if (resolve(data, path) === undefined && !FILLED_LATER.has(path)) {
            add('unknown-path', `${where}.${prop}: nothing at "${path}" in the data model`, c.id)
          }
          break
        }
        case 'action':
          checkAction(value, EVENTS[key], message => add('action', `${where}.${prop}: ${message}`, c.id))
          break
      }
    }
    // A room card's Book buttons need /choice to say which rate was clicked;
    // without it the card would show rates nobody can book.
    if (c.component === 'RoomCard' && c.action !== undefined && c.choice === undefined) {
      add('prop', `${where}: a RoomCard with an action needs "choice" bound to /choice`, c.id)
    }
    // Every image needs its alt text, from the same asset as its url.
    if (c.component === 'Image') {
      const url = bindingPath(c.url)
      const description = bindingPath(c.description)
      if (c.url === undefined) add('prop', `${where}: an Image needs "url" bound to an asset's url`, c.id)
      if (c.description === undefined) add('prop', `${where}: an Image needs "description" bound to its asset's alt text`, c.id)
      else if (BINDINGS['Image.url']!(url ?? '') && BINDINGS['Image.description']!(description ?? '') && assetOf(url) !== assetOf(description)) {
        add('binding-path', `${where}: the description must be the alt text of the same asset as the url`, c.id)
      }
    }
  }
  // Choosing a room puts its quote and Continue in the summary: without one
  // (bound to the quote, with its action), a visitor can choose a room but
  // never reach checkout. The binding and action are checked above.
  const reached = components.filter(c => reachable.has(c.id))
  const summary = (c: Component) => c.component === 'RateSummary' && c.quote !== undefined && c.action !== undefined
  if (reached.some(c => c.component === 'RoomCard' && c.action !== undefined) && !reached.some(summary)) {
    add('structure', 'a page whose rooms can be booked needs a RateSummary with its quote and action')
  }
  checkTabs(components, byId, add)
  return violations
}

/**
 * What sits in a tab is hidden until the visitor opens it, and scrolling to
 * a hidden section does nothing. So the rooms (choosing an offer scrolls to
 * them) stay out of tabs, and no button scrolls into one.
 */
function checkTabs(components: Component[], byId: Map<string, Component>, add: (code: ViolationCode, message: string, componentId?: string) => void): void {
  const inTabs = new Set<string>()
  const queue = components.filter(c => c.component === 'Tabs').flatMap(c => staticRefs(c))
  while (queue.length) {
    const id = queue.shift()!
    const c = byId.get(id)
    if (!c || inTabs.has(id)) continue
    inTabs.add(id)
    queue.push(...staticRefs(c))
    if (isTemplate(c.children)) queue.push(c.children.componentId)
  }
  for (const c of components) {
    if (c.component === 'RoomList' && inTabs.has(c.id)) add('structure', `RoomList "${c.id}" may not be inside tabs: choosing an offer scrolls to the rooms`, c.id)
    const event = isObject(c.action) && isObject(c.action.event) ? c.action.event : undefined
    const section = event?.name === 'scrollTo' && isObject(event.context) ? event.context.section : undefined
    if (typeof section === 'string' && inTabs.has(section)) add('action', `${c.component} "${c.id}": "${section}" is inside tabs, so scrolling to it does nothing`, c.id)
  }
}

/** The copy the model wrote, in component order, as `{ id: "<component>.<prop>", text }`. */
export function copyItems(messages: unknown[]): Array<{ id: string, text: string }> {
  return messages.flatMap((m) => {
    const surface = isObject(m) && isObject(m.createSurface) ? m.createSurface : undefined
    const components = Array.isArray(surface?.components) ? (surface.components.filter(isObject) as Component[]) : []
    return components.flatMap(c => [
      ...(COPY_PROPS[c.component] ?? []).map(prop => ({ id: `${c.id}.${prop}`, text: c[prop] })),
      ...(c.component === 'Tabs' && Array.isArray(c.tabs) ? c.tabs : []).map((t, i) => ({ id: `${c.id}.tabs.${i}.title`, text: isObject(t) ? t.title : undefined }))
    ].filter((item): item is { id: string, text: string } => typeof item.text === 'string' && item.text.length > 0))
  })
}

function checkCopy(value: string, fail: (hit: [ViolationCode, string]) => void): void {
  if (!allowedChars(value.normalize('NFC'))) fail(['copy-chars', 'characters outside Latin letters and common punctuation'])
  const text = normalize(value)
  for (const [code, rule, what] of COPY_RULES) if (rule.test(text)) fail([code, what])
}

function checkAction(value: unknown, rule: (typeof EVENTS)[string] | undefined, fail: (message: string) => void): void {
  const event = isObject(value) ? value.event : undefined
  if (!rule) return fail('no event is allowed here')
  if (!isObject(value) || !isObject(event) || Object.keys(value).length !== 1) return fail('only events are allowed')
  if (event.name !== rule.name) return fail(`only the event "${rule.name}" is allowed here, got "${String(event.name)}"`)
  if (Object.keys(event).some(k => k !== 'name' && k !== 'context')) return fail(`event "${rule.name}" has unexpected keys`)
  const context = event.context ?? {}
  if (!isObject(context)) return fail('the event context must be a map')
  const expected = Object.keys(rule.context)
  if (Object.keys(context).length !== expected.length || !expected.every(k => Object.hasOwn(context, k))) {
    return fail(`event "${rule.name}" must carry exactly: ${expected.join(', ') || 'nothing'}`)
  }
  for (const [key, ctxRule] of Object.entries(rule.context)) {
    const ctxValue = context[key]
    const ok = 'binding' in ctxRule ? bindingPath(ctxValue) === ctxRule.binding : typeof ctxValue === 'string' && ctxRule.literal.test(ctxValue)
    if (!ok) return fail(`event "${rule.name}" context "${key}" is not allowed here`)
  }
}
