import { shallowRef, type ShallowRef } from 'vue'
import { MessageProcessor, type ActionPayload, type SurfaceModel } from '@a2ui/web_core'
import { hotelCatalog } from '../catalog/hotel'

/** The page surface the server sends (see server/a2ui/fixtures.ts). */
export const PAGE_SURFACE_ID = 'page'

/** Events the page itself handles; everything else goes to the server first. */
const CLIENT_EVENTS = new Set(['scrollTo', 'startBooking'])

/** A search answer resets rooms, rates and the quote, so it outdates earlier answers. */
const RESETS_ALL = 'searchAvailability'

export interface ActionResponse {
  handled: boolean
  messages: unknown[]
  /** For the visitor's agent: what the action returns. */
  output?: unknown
}

/** Who sent an action: a click on the page, or the visitor's agent (WebMCP). */
export type Caller = 'a2ui' | 'webmcp'

export interface PageSessionOptions {
  /** Sends one A2UI action message (POST /api/a2ui/action). */
  post: (body: { version: '1.0', caller?: 'webmcp', action: ActionPayload }) => Promise<ActionResponse>
  /** Page events, and events the server leaves to the client. */
  onClientAction: (action: ActionPayload) => void
  /** The server rejected an action or could not be reached; `detail` is the server's message, if any. */
  onError: (action: ActionPayload, detail: string | undefined) => void
  /** The server's answer to an action was applied to the page. */
  onApplied?: (action: ActionPayload) => void
}

export interface PageSession {
  surface: Readonly<ShallowRef<SurfaceModel | undefined>>
  /** Shows a page (A2UI messages), replacing the current one. */
  show: (messages: unknown[]) => void
  /** Swaps in a composed page, unless the visitor has acted on this one. */
  offer: (messages: unknown[]) => boolean
  /** The visitor started using the page (typing, clicking): no more swaps. */
  markInteracted: () => void
  /**
   * Runs a server action for the visitor's agent, like a click: same order,
   * same page update. Resolves with the action's output; rejects with the
   * server's message, or if a later action outdated the answer.
   */
  call: (name: string, context: Record<string, unknown>) => Promise<unknown>
  dispose: () => void
}

function serverMessage(err: unknown): string | undefined {
  // ofetch puts the response body on `data`; h3's createError puts its `data` inside it.
  const message = (err as { data?: { data?: { message?: unknown } } } | null)?.data?.data?.message
  return typeof message === 'string' ? message : undefined
}

/**
 * One booking page in the browser: its A2UI processor, the swap from the
 * standard page to the composed one, and the round trip of actions. Answers
 * are applied in click order, only to the page that sent them, and only if
 * no later action outdated them (two quick "Book" clicks, or a search after
 * a click).
 */
export function createPageSession(options: PageSessionOptions): PageSession {
  const surface = shallowRef<SurfaceModel>()
  let processor: MessageProcessor | undefined
  let interacted = false
  let seq = 0
  const lastSeq = new Map<string, number>()
  // Answers are applied one after another, in the order of the clicks.
  let applying: Promise<void> = Promise.resolve()

  /** Settles an agent's call; clicks have none. */
  interface Reply {
    resolve: (output: unknown) => void
    reject: (err: Error) => void
  }

  function handle(owner: MessageProcessor, action: ActionPayload, reply?: Reply): void | Promise<void> {
    interacted = true
    if (CLIENT_EVENTS.has(action.name)) return options.onClientAction(action)
    const mine = ++seq
    lastSeq.set(action.name, mine)
    const current = () => processor === owner
      && (lastSeq.get(action.name) ?? 0) <= mine
      && (lastSeq.get(RESETS_ALL) ?? 0) <= mine
    const answer = options.post({ version: '1.0', ...(reply ? { caller: 'webmcp' as const } : {}), action })
      .then(value => ({ ok: true as const, value }), (err: unknown) => ({ ok: false as const, err }))
    applying = applying.then(async () => {
      const result = await answer
      if (!current()) return reply?.reject(new Error(`${action.name} was outdated by a later action`))
      if (!result.ok) {
        // The agent gets the error; the visitor did not click, so no toast.
        if (reply) return reply.reject(new Error(serverMessage(result.err) ?? `${action.name} failed`))
        return options.onError(action, serverMessage(result.err))
      }
      if (!result.value.handled) {
        if (reply) return reply.reject(new Error(`${action.name} is not available to agents`))
        return options.onClientAction(action)
      }
      owner.processMessages(result.value.messages as never)
      // The page is updated: the agent's call succeeded, whatever a listener does next.
      reply?.resolve(result.value.output)
      options.onApplied?.(action)
    }).catch((err: unknown) => {
      reply?.reject(new Error(`${action.name} could not be applied`))
      console.error(`[page] answer to ${action.name} could not be applied`, err)
    })
    return applying
  }

  function show(messages: unknown[]) {
    const next: MessageProcessor = new MessageProcessor([hotelCatalog], action => handle(next, action))
    next.processMessages(messages as never)
    const page = next.getSurface(PAGE_SURFACE_ID)
    if (!page) {
      next.dispose()
      throw new Error('the messages do not create the page surface')
    }
    processor?.dispose()
    processor = next
    surface.value = page
  }

  return {
    surface,
    show,
    offer(messages) {
      if (interacted) return false
      show(messages)
      return true
    },
    markInteracted() {
      interacted = true
    },
    call(name, context) {
      const owner = processor
      if (!owner) return Promise.reject(new Error('there is no page yet'))
      if (CLIENT_EVENTS.has(name)) return Promise.reject(new Error(`${name} is not available to agents`))
      const action: ActionPayload = { name, surfaceId: PAGE_SURFACE_ID, sourceComponentId: 'webmcp', timestamp: new Date().toISOString(), context }
      return new Promise((resolve, reject) => void handle(owner, action, { resolve, reject }))
    },
    dispose() {
      processor?.dispose()
      processor = undefined
      surface.value = undefined
    }
  }
}
