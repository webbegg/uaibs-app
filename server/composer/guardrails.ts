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
// - Policy: copy the model writes is Latin script and has no numbers or
//   prices, no urgency or scarcity, no claims only data may make (free
//   cancellation, best price, discounts) and no links. A denylist can never
//   be complete; the evals (T8) and human spot checks back it up.
import type { PageData } from '../../shared/hotel/page-data'
import { HOTEL_CATALOG_ID } from '../../shared/a2ui/hotel-catalog'
import { PAGE_SURFACE_ID } from '../a2ui/fixtures'

export type ViolationCode
  = | 'structure' | 'notice-missing' | 'data-write' | 'component' | 'prop' | 'prop-value'
    | 'unknown-path' | 'binding-path' | 'action'
    | 'copy-script' | 'copy-number' | 'copy-urgency' | 'copy-claim' | 'copy-url'

export interface Violation {
  code: ViolationCode
  componentId?: string
  message: string
}

type Component = Record<string, unknown> & { id: string, component: string }

// --- Components and their props --------------------------------------------

/**
 * - copy: a literal string the model writes (policy-checked)
 * - choice: a literal enum or number (the catalog schema checks the value)
 * - choices: a list of literal enums
 * - ref, refs: child component ids
 * - template: a grid repeating its card over its list
 * - binding: a data-model path (see BINDINGS)
 * - action: an event (see EVENTS)
 */
type Kind = 'copy' | 'choice' | 'choices' | 'ref' | 'refs' | 'template' | 'binding' | 'action'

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
  PersonalizationNotice: { signals: 'binding', optOut: 'action' },
  HotelHero: { headline: 'copy', subhead: 'copy', hotel: 'binding', asset: 'binding', mood: 'choice', cta: 'ref' },
  BookingWidget: { booking: 'binding', action: 'action' },
  RateSummary: { quote: 'binding', action: 'action' },
  OfferGrid: { title: 'copy', children: 'template' },
  RoomList: { title: 'copy', children: 'template' },
  ExperienceGrid: { title: 'copy', children: 'template' },
  OfferCard: { offer: 'binding', pitch: 'copy', action: 'action' },
  RoomCard: { room: 'binding', pitch: 'copy', action: 'action' },
  ExperienceCard: { experience: 'binding', pitch: 'copy' },
  ReviewHighlights: { title: 'copy', reviews: 'binding' },
  LocalInfo: { title: 'copy', weather: 'binding', note: 'copy' },
  TrustBar: { badges: 'choices', freeCancellation: 'binding' }
}

/** Props whose literal strings the model writes, per component. */
export const COPY_PROPS: Record<string, string[]> = Object.fromEntries(
  Object.entries(COMPONENTS).map(([name, props]) => [name, Object.keys(props).filter(p => props[p] === 'copy')])
)

/** Where each binding may point. `''` is the item of a template. */
const BINDINGS: Record<string, (path: string) => boolean> = {
  'PersonalizationNotice.signals': p => p === '/personalization/signals',
  'HotelHero.hotel': p => p === '/hotel',
  'HotelHero.asset': p => /^\/assets\/[a-z0-9_]+$/.test(p),
  'BookingWidget.booking': p => p === '/booking',
  'RateSummary.quote': p => p === '/quote',
  'ReviewHighlights.reviews': p => p === '/reviews',
  'LocalInfo.weather': p => p === '/weather',
  'TrustBar.freeCancellation': p => p === '/quote/freeCancellation',
  'OfferCard.offer': p => p === '',
  'RoomCard.room': p => p === '',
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
  'RoomCard.action': { name: 'selectRoom', context: { roomId: { binding: 'id' }, booking: { binding: '/booking' } } },
  'PersonalizationNotice.optOut': { name: 'optOutPersonalization', context: {} },
  'Button.action': { name: 'scrollTo', context: { section: { literal: /^[a-z][a-z_]*$/ } } }
}

// --- Copy -------------------------------------------------------------------

// Matched against lower-case text without accents or invisible characters.
const COPY_RULES: Array<[ViolationCode, RegExp, string]> = [
  ['copy-url', /https?:|www\.|mailto:|javascript:|\S@\S|\]\(|\b[a-z0-9-]+\.[a-z]{2,}\b/, 'links and e-mail addresses'],
  ['copy-number', /\p{N}|\p{Sc}|\b(?:eur|euros?|usd|dollars?|dolares|chf|gbp)\b|\b(?:pro|per|por|par|a) (?:nacht|night|noche|nuit)\b/u, 'numbers or prices'],
  ['copy-urgency', new RegExp([
    // en
    'hurry', '\\bonly (?:a )?few\\b', '\\bfew (?:\\w+ )?left\\b', '\\b(?:rooms?|spots?|places?) left\\b', 'selling (?:out|fast|quickly)', 'last chance', '\\blast (?:few )?rooms?\\b',
    'almost (?:gone|full|sold out)', '\\blimited (?:availability|offer|time|rooms?|places|spots)', 'today only', 'ends soon', 'don\'?t miss', 'book (?:now|today)', 'act now',
    'while (?:stocks?|supplies) last', 'sold out', 'going fast', 'high demand', 'in demand',
    // de
    '\\bnur noch (?:heute|wenige|\\w+ (?:zimmer|platze?))', '\\bwenige (?:freie )?(?:zimmer|platze?)\\b', '\\bbegrenzt', 'beeil', 'letzte (?:chance|zimmer|gelegenheit)', 'nur heute',
    'fast ausgebucht', 'ausverkauft', 'schnell (?:sein|buchen|zugreifen)', 'jetzt (?:buchen|zugreifen|sichern)',
    // es
    'date prisa', 'ultim[ao]s? (?:habitacion|plaza|oportunidad|unidad|dia)', 'solo quedan', 'quedan pocas', 'pocas habitaciones', '(?:oferta|tiempo|disponibilidad|plazas) limitad',
    'no te lo pierdas', 'solo hoy', 'se agota', 'agotad', 'casi complet', 'reserva (?:ya|ahora|hoy)',
    // fr
    'depechez', 'plus que \\w+ (?:chambre|place)', 'derniere chance', 'dernieres? (?:chambre|place)', 'aujourd\'?hui seulement', '(?:duree|offre|disponibilite) limitee',
    'ne manquez pas', 'presque complet', 'reservez (?:vite|maintenant|des maintenant)', '\\bvite\\b', 'epuise', 'peu de chambres'
  ].join('|')), 'urgency or scarcity'],
  ['copy-claim', new RegExp([
    'free cancel', 'cancelacion gratuita', 'kostenlose? storn', 'annulation gratuite',
    'best (?:price|rate)', 'lowest price', 'cheapest', 'price match', 'mejor precio', 'precio mas bajo', 'besten? preis', 'gunstigst', 'meilleur prix', 'prix le plus bas',
    'discount', 'rabatt', 'descuento', 'rebaja', 'guarantee', 'garantiert', 'garantizad', '\\bgaranti\\b', 'free upgrade', 'kostenlose[sn]? upgrade'
  ].join('|')), 'claims that only booking data may make']
]

/** NFKC folds fullwidth forms; format characters (zero-width) are dropped. */
function normalize(text: string): string {
  return text.normalize('NFKC').replace(/\p{Cf}/gu, '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Copy is in a Latin-script locale: other scripts are look-alikes or noise. */
const NON_LATIN = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}\p{N}]/u

// --- Helpers ----------------------------------------------------------------

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bindingPath(value: unknown): string | undefined {
  return isObject(value) && typeof value['@path'] === 'string' && Object.keys(value).length === 1 ? value['@path'] : undefined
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
  const notice = root ? staticRefs(root).find(id => byId.get(id)?.component === 'PersonalizationNotice') : undefined
  if (!notice) add('notice-missing', 'the AI notice (PersonalizationNotice) must be a direct child of root')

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
          } else if (resolve(data, path) === undefined) {
            add('unknown-path', `${where}.${prop}: nothing at "${path}" in the data model`, c.id)
          }
          break
        }
        case 'action':
          checkAction(value, EVENTS[key], message => add('action', `${where}.${prop}: ${message}`, c.id))
          break
      }
    }
  }
  return violations
}

function checkCopy(value: string, fail: (hit: [ViolationCode, string]) => void): void {
  if (NON_LATIN.test(value.normalize('NFKC').replace(/\p{Cf}/gu, ''))) fail(['copy-script', 'characters outside the Latin script'])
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
