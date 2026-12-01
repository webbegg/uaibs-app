// One registry of actions for every caller: clicks on the page (A2UI action
// events) and the visitor's agent (WebMCP). An action validates its input with
// its own Zod schema and answers with A2UI messages for the page, plus plain
// data for an agent. The context type is the app's: the registry only passes it
// through.
import { z } from 'zod'

/** The caller sent input the action does not accept: a 400, not a server error. */
export class ActionError extends Error {
  readonly statusCode = 400
}

export interface ActionResult {
  /** A2UI messages for the page (`updateDataModel`), applied for every caller. */
  messages: unknown[]
  /** What an agent gets back: facts only, never profile data. */
  output?: unknown
}

// `run` is a method, so an action of any input type is an `Action<unknown, C>`
// (methods are bivariant): the registry takes a list of mixed actions and
// checks each input with the action's own schema before `run`.
export interface Action<I = unknown, C = unknown> {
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
  run(input: I, ctx: C): ActionResult
}

export interface ActionDescription {
  name: string
  description: string
  /** JSON Schema of the input. */
  inputSchema: Record<string, unknown>
  annotations: { readOnlyHint: boolean, consequentialHint: boolean, untrustedContentHint: boolean }
}

export function defineAction<I, C>(action: Action<I, C>): Action<I, C> {
  if (action.readOnly && action.consequential) throw new Error(`action "${action.name}" cannot be read-only and consequential`)
  return action
}

export interface ActionRegistry<C> {
  has: (name: string) => boolean
  /** Validates the input, then runs the action. Throws ActionError for an unknown action or bad input. */
  run: (name: string, input: unknown, ctx: C) => ActionResult
  describe: () => ActionDescription[]
}

export function createRegistry<C>(actions: Action<unknown, C>[]): ActionRegistry<C> {
  const byName = new Map<string, Action<unknown, C>>()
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
