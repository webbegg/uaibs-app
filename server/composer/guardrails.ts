// Truth and policy guardrails for a page the model composed (research §2,
// step 6). They run after the A2UI parser has checked the messages against
// the catalog schemas, and before anything reaches the visitor.
//
// - Truth: the model writes no data. Every fact is a binding into the data
//   model the server built from tool results, and each binding must point at
//   data of the right kind for its component.
// - Policy: copy the model writes has no numbers or prices, no urgency or
//   scarcity, no claims only data may make (free cancellation, best price,
//   discounts) and no links.
// - Actions: only the booking events, each with its own context.
import type { PageData } from '../../shared/hotel/page-data'
import { HOTEL_CATALOG_ID } from '../../shared/a2ui/hotel-catalog'
import { PAGE_SURFACE_ID } from '../a2ui/fixtures'

export type ViolationCode
  = | 'structure' | 'notice-missing' | 'data-write' | 'unknown-path' | 'binding-path'
    | 'action' | 'function-call' | 'copy-number' | 'copy-urgency' | 'copy-claim' | 'copy-url'

export interface Violation {
  code: ViolationCode
  componentId?: string
  message: string
}

type Component = Record<string, unknown> & { id: string, component: string }

// --- Bindings -------------------------------------------------------------

/** Where each data-bound prop may point. `''` is a template item. */
const BINDINGS: Record<string, Record<string, (path: string) => boolean>> = {
  PersonalizationNotice: { signals: p => p === '/personalization/signals' },
  HotelHero: { hotel: p => p === '/hotel', asset: p => /^\/assets\/[a-z0-9_]+$/.test(p) },
  BookingWidget: { booking: p => p === '/booking' },
  RateSummary: { quote: p => p === '/quote' },
  ReviewHighlights: { reviews: p => p === '/reviews' },
  LocalInfo: { weather: p => p === '/weather' },
  TrustBar: { freeCancellation: p => p === '/quote/freeCancellation' },
  OfferCard: { offer: p => p === '' },
  RoomCard: { room: p => p === '' },
  ExperienceCard: { experience: p => p === '' }
}

/** The only templates: each grid repeats its own card over its own list. */
const TEMPLATES: Record<string, { path: string, card: string }> = {
  OfferGrid: { path: '/offers', card: 'OfferCard' },
  RoomList: { path: '/rooms', card: 'RoomCard' },
  ExperienceGrid: { path: '/experiences', card: 'ExperienceCard' }
}

// --- Actions --------------------------------------------------------------

type ContextRule = { binding: string } | { literal: RegExp }

const EVENTS: Record<string, Record<string, ContextRule>> = {
  searchAvailability: { booking: { binding: '/booking' } },
  startBooking: { quote: { binding: '/quote' } },
  viewOffer: { offerId: { binding: 'id' } },
  selectRoom: { roomId: { binding: 'id' } },
  optOutPersonalization: {},
  scrollTo: { section: { literal: /^[a-z][a-z_]*$/ } }
}

const ACTION_PROPS = new Set(['action', 'optOut'])

// --- Copy -----------------------------------------------------------------

const COPY_PROPS: Record<string, string[]> = {
  HotelHero: ['headline', 'subhead'],
  OfferGrid: ['title'],
  RoomList: ['title'],
  ExperienceGrid: ['title'],
  ReviewHighlights: ['title'],
  LocalInfo: ['title', 'note'],
  OfferCard: ['pitch'],
  RoomCard: ['pitch'],
  ExperienceCard: ['pitch'],
  Text: ['text'],
  TextField: ['label', 'placeholder']
}

/** Bound copy props would show data as if the model wrote it. */
const LITERAL_ONLY = new Set(['Text.text', 'TextField.label', 'TextField.placeholder'])

// Matched against lower-case text without accents.
const COPY_RULES: Array<[ViolationCode, RegExp, string]> = [
  ['copy-url', /https?:|www\.|\S@\S|\.(?:com|es|de|fr|net|org|eu)\b/, 'links and e-mail addresses'],
  ['copy-number', /\d|[€$£]|\b(?:eur|euros?|usd|dollars?)\b/, 'numbers or prices'],
  ['copy-urgency', new RegExp([
    // en
    'hurry', 'selling fast', 'last chance', 'last rooms?', '\\bonly \\w+ left', 'few left', 'almost gone', 'limited time', 'today only', 'ends soon', 'don\'?t miss',
    // de
    'nur noch', 'beeil', 'letzte chance', 'letzten? zimmer', 'nur heute', 'fast ausgebucht', 'begrenzt',
    // es
    'date prisa', 'ultim[ao]s? (?:habitacion|plaza|oportunidad)', 'solo quedan', 'quedan pocas', 'tiempo limitado', 'no te lo pierdas', 'solo hoy', 'se agota', 'casi completo',
    // fr
    'depechez', 'plus que \\w+ (?:chambre|place)', 'derniere chance', 'dernieres? (?:chambre|place)', 'aujourd\'?hui seulement', 'duree limitee', 'ne manquez pas', 'presque complet', '\\bvite\\b'
  ].join('|')), 'urgency or scarcity'],
  ['copy-claim', new RegExp([
    'free cancel', 'cancelacion gratuita', 'kostenlose? storn', 'annulation gratuite',
    'best price', 'mejor precio', 'besten? preis', 'meilleur prix',
    'discount', 'rabatt', 'descuento', 'remise', 'reduction', 'guarantee', 'garantiert', 'garantizad', 'garanti'
  ].join('|')), 'claims that only booking data may make']
]

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// --- Helpers --------------------------------------------------------------

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bindingPath(value: unknown): string | undefined {
  return isObject(value) && typeof value['@path'] === 'string' ? value['@path'] : undefined
}

function isTemplate(value: unknown): value is { componentId: string, path: string } {
  return isObject(value) && typeof value.componentId === 'string' && typeof value.path === 'string'
}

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
  const refs: string[] = []
  for (const key of ['child', 'cta']) if (typeof component[key] === 'string') refs.push(component[key] as string)
  if (Array.isArray(component.children)) refs.push(...component.children.filter(c => typeof c === 'string'))
  return refs
}

// --- Check ----------------------------------------------------------------

export function checkPage(messages: unknown[], data: PageData): Violation[] {
  const violations: Violation[] = []
  const add = (code: ViolationCode, message: string, componentId?: string) => violations.push({ code, message, ...(componentId ? { componentId } : {}) })

  const surfaces: Array<Record<string, unknown>> = []
  for (const message of messages) {
    if (!isObject(message)) {
      add('structure', 'a message is not an object')
    } else if ('updateDataModel' in message) {
      add('data-write', 'the model may not write the data model (updateDataModel)')
    } else if (isObject(message.createSurface)) {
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

  const components = (Array.isArray(surface.components) ? surface.components : []).filter(isObject) as Component[]
  const byId = new Map(components.map(c => [c.id, c]))

  const root = byId.get('root')
  const notice = root ? staticRefs(root).find(id => byId.get(id)?.component === 'PersonalizationNotice') : undefined
  if (!notice) add('notice-missing', 'the AI notice (PersonalizationNotice) must be a direct child of root')

  const templated = new Set<string>()
  const referenced = new Set<string>()
  for (const c of components) {
    for (const id of staticRefs(c)) referenced.add(id)
    if (isTemplate(c.children)) templated.add(c.children.componentId)
  }

  for (const c of components) {
    const where = `${c.component} "${c.id}"`
    for (const [prop, value] of Object.entries(c)) {
      if (prop === 'id' || prop === 'component') continue

      if (ACTION_PROPS.has(prop)) {
        checkAction(value, c, (message) => add('action', `${where}.${prop}: ${message}`, c.id))
        continue
      }

      if (prop === 'children' && isTemplate(value)) {
        const rule = TEMPLATES[c.component]
        const target = byId.get(value.componentId)
        if (!rule || rule.path !== value.path || target?.component !== rule.card) {
          add('binding-path', `${where} may not repeat "${value.componentId}" over ${value.path}`, c.id)
        } else if (!Array.isArray(resolve(data, value.path))) {
          add('unknown-path', `${where}: no list at ${value.path}`, c.id)
        }
        continue
      }

      const path = bindingPath(value)
      if (path !== undefined) {
        const allowed = BINDINGS[c.component]?.[prop]
        if (!allowed || !allowed(path) || LITERAL_ONLY.has(`${c.component}.${prop}`)) {
          add('binding-path', `${where}.${prop} may not be bound to "${path}"`, c.id)
        } else if (path === '') {
          if (!templated.has(c.id) || referenced.has(c.id)) add('binding-path', `${where} binds its item but is not only a template card`, c.id)
        } else if (resolve(data, path) === undefined) {
          add('unknown-path', `${where}.${prop}: nothing at "${path}" in the data model`, c.id)
        }
        continue
      }

      if (JSON.stringify(value)?.includes('"call"')) {
        add('function-call', `${where}.${prop}: function calls are not allowed`, c.id)
        continue
      }

      if (typeof value === 'string' && COPY_PROPS[c.component]?.includes(prop)) {
        const text = normalize(value)
        for (const [code, rule, what] of COPY_RULES) {
          if (rule.test(text)) add(code, `${where}.${prop} contains ${what}: "${value}"`, c.id)
        }
      }
    }
  }
  return violations
}

function checkAction(value: unknown, component: Component, fail: (message: string) => void): void {
  const event = isObject(value) ? value.event : undefined
  if (!isObject(value) || !isObject(event) || Object.keys(value).length !== 1) return fail('only events are allowed')
  const name = event.name
  const rules = typeof name === 'string' && Object.hasOwn(EVENTS, name) ? EVENTS[name]! : undefined
  if (!rules) return fail(`unknown event "${String(name)}"`)
  if (Object.keys(event).some(k => k !== 'name' && k !== 'context')) return fail(`event "${name}" has unexpected keys`)
  const context = event.context ?? {}
  if (!isObject(context)) return fail('the event context must be a map')
  for (const [key, ctxValue] of Object.entries(context)) {
    const rule = Object.hasOwn(rules, key) ? rules[key] : undefined
    if (!rule) return fail(`event "${name}" may not carry "${key}"`)
    const path = bindingPath(ctxValue)
    const ok = 'binding' in rule ? path === rule.binding : typeof ctxValue === 'string' && rule.literal.test(ctxValue)
    if (!ok) return fail(`event "${name}" context "${key}" is not allowed here`)
  }
  void component
}
