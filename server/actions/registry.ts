// One registry of booking actions for every caller (research §11): the page's
// A2UI action events (button clicks), and the visitor's browser agent through
// WebMCP. An action validates its input with its own Zod schema, reads facts
// only from the tools, and answers with the A2UI messages that update the page
// the visitor sees, plus plain data for an agent.
import { z } from 'zod'
import type { PageBasis } from '../composer/compose'

/** The caller sent input the action does not accept: a 400, not a server error. */
export class ActionError extends Error {
  readonly statusCode = 400
}

export interface ActionContext {
  /** The hotel, stay and signals of the page the visitor sees. */
  basis: PageBasis
  /** Who asked: a click on the page, or the visitor's agent. */
  caller: 'a2ui' | 'webmcp'
}

export interface ActionResult {
  /** A2UI messages for the page (`updateDataModel`), applied for every caller. */
  messages: unknown[]
  /** What an agent gets back: facts only, never profile data. */
  output?: unknown
}

export interface BookingAction<I = unknown> {
  /** The A2UI event name. */
  name: string
  /** What it does, for agents: when to call it and what it returns. */
  description: string
  input: z.ZodType<I>
  /** No effect besides reading (WebMCP `readOnlyHint`). */
  readOnly: boolean
  /** Has an effect the visitor must confirm, e.g. starts a booking (`consequentialHint`). */
  consequential?: boolean
  /** The output includes third-party text, e.g. reviews (`untrustedContentHint`). */
  untrustedContent?: boolean
  run: (input: I, ctx: ActionContext) => ActionResult
}

export interface ActionDescription {
  name: string
  description: string
  /** JSON Schema of the input. */
  inputSchema: Record<string, unknown>
  annotations: { readOnlyHint: boolean, consequentialHint: boolean, untrustedContentHint: boolean }
}

export function defineAction<I>(action: BookingAction<I>): BookingAction<I> {
  if (action.readOnly && action.consequential) throw new Error(`action "${action.name}" cannot be read-only and consequential`)
  return action
}

export interface ActionRegistry {
  has: (name: string) => boolean
  /** Validates the input, then runs the action. Throws ActionError for an unknown action or bad input. */
  run: (name: string, input: unknown, ctx: ActionContext) => ActionResult
  describe: () => ActionDescription[]
}

export function createRegistry(actions: BookingAction<never>[]): ActionRegistry {
  const byName = new Map<string, BookingAction<never>>()
  for (const a of actions) {
    if (byName.has(a.name)) throw new Error(`duplicate action "${a.name}"`)
    byName.set(a.name, a)
  }
  return {
    has: name => byName.has(name),
    run(name, input, ctx) {
      const action = byName.get(name)
      if (!action) throw new ActionError(`unknown action "${name}"`)
      const parsed = action.input.safeParse(input)
      if (!parsed.success) throw new ActionError(`invalid ${name}: ${z.prettifyError(parsed.error)}`)
      return action.run(parsed.data, ctx)
    },
    describe: () => [...byName.values()].map(a => ({
      name: a.name,
      description: a.description,
      inputSchema: z.toJSONSchema(a.input, { io: 'input' }) as Record<string, unknown>,
      annotations: { readOnlyHint: a.readOnly, consequentialHint: a.consequential ?? false, untrustedContentHint: a.untrustedContent ?? false }
    }))
  }
}
